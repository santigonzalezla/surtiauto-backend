import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import type {Paginated} from '../../interfaces/Paginated.js';
import type {ProductCatalogSummary} from '../../interfaces/ProductCatalogSummary.js';
import type {AdminProductFiltersDto, ProductFiltersDto} from './dto/product-filters.dto.js';
import {ProductStatus, type AdminProductCardEntity, type ProductCardEntity, type ProductDetailEntity, type ProductFeedItemEntity, type ProductSitemapEntryEntity} from './entities/product.entity.js';
import {PRODUCT_CARD_INCLUDE, PRODUCT_DETAIL_INCLUDE, toProductCard, toProductDetail} from './product.mapper.js';
import {buildAdminWhere, buildPublicWhere, DEFAULT_PAGE_SIZE, PRODUCT_ORDER_BY, SEARCH_MATCH_LIMIT} from './product-where.util.js';
import {SearchService} from '../search/search.service.js';
import {normalizeSearchTerm} from '../search/search-term.util.js';
import type {ProductWhereInput} from '../prisma/prisma.types.js';

const FEATURED_LIMIT    = 12;
const TOP_ORDERED_LIMIT = 24;
const TOP_ORDERED_DAYS  = 90;   // ventana de pedidos que cuenta para "lo más pedido"

// Solo se registra la búsqueda tal como la escribió la persona (con o sin categoría):
// cargar más, ordenar o filtrar los resultados no es una búsqueda nueva
const isFreshSearch = (filters: ProductFiltersDto): boolean =>
    (filters.page ?? 1) === 1
    && (filters.sort ?? 'recommended') === 'recommended'
    && !filters.brand && !filters.attributes && !filters.make && !filters.model && !filters.year
    && filters.minPrice === undefined && filters.maxPrice === undefined
    && !filters.inStock && !filters.hasVolumePrice;
const PUBLISHED_LIVE = {status: ProductStatus.PUBLISHED, deletedAt: null, category: {isActive: true, deletedAt: null}};

// Lecturas del catálogo: tienda, SEO (sitemap, conteo, feed) y panel
@Injectable()
export class ProductQueryService
{
    private readonly logger = new Logger(ProductQueryService.name);

    constructor(
        private readonly prisma:        PrismaService,
        private readonly searchService: SearchService,
    ) {}

    // ─── TIENDA ──────────────────────────────────────────────────────────────────

    async findPublic(filters: ProductFiltersDto): Promise<Paginated<ProductCardEntity>>
    {
        try
        {
            const page           = filters.page ?? 1;
            const limit          = filters.limit ?? DEFAULT_PAGE_SIZE;
            const normalizedTerm = filters.search ? normalizeSearchTerm(filters.search) : undefined;
            const matchingIds    = normalizedTerm ? await this.searchService.findRankedProductIds(normalizedTerm, SEARCH_MATCH_LIMIT) : undefined;
            const where          = buildPublicWhere(filters, matchingIds);

            // Con búsqueda y orden "recomendado" manda la relevancia, que Prisma no sabe ordenar
            const result = matchingIds && (filters.sort ?? 'recommended') === 'recommended'
                ? await this.findByRelevance(where, matchingIds, page, limit)
                : await this.findByOrder(where, filters, page, limit);

            if (filters.search && normalizedTerm && isFreshSearch(filters)) void this.searchService.recordSearch(filters.search, normalizedTerm, result.total);
            return result;
        }
        catch (error)
        {
            this.logger.error('findPublic → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    private async findByOrder(where: ProductWhereInput, filters: ProductFiltersDto, page: number, limit: number): Promise<Paginated<ProductCardEntity>>
    {
        const [products, total] = await this.prisma.$transaction([
            this.prisma.product.findMany({
                where,
                orderBy: PRODUCT_ORDER_BY[filters.sort ?? 'recommended'],
                skip:    (page - 1) * limit,
                take:    limit,
                include: PRODUCT_CARD_INCLUDE,
            }),
            this.prisma.product.count({where}),
        ]);

        return {data: products.map(toProductCard), total, page, limit};
    }

    // Filtra en la base, ordena en memoria según el ranking de la búsqueda y pagina
    private async findByRelevance(where: ProductWhereInput, rankedIds: string[], page: number, limit: number): Promise<Paginated<ProductCardEntity>>
    {
        const filteredRows = await this.prisma.product.findMany({where, select: {id: true}});
        const filteredIds  = new Set(filteredRows.map(filteredRow => filteredRow.id));
        const orderedIds   = rankedIds.filter(productId => filteredIds.has(productId));
        const pageIds      = orderedIds.slice((page - 1) * limit, page * limit);

        const products    = await this.prisma.product.findMany({where: {id: {in: pageIds}}, include: PRODUCT_CARD_INCLUDE});
        const productById = new Map(products.map(product => [product.id, product]));
        const pageCards   = pageIds.flatMap(productId => (productById.has(productId) ? [toProductCard(productById.get(productId)!)] : []));

        return {data: pageCards, total: orderedIds.length, page, limit};
    }

    async findFeatured(): Promise<ProductCardEntity[]>
    {
        try
        {
            const products = await this.prisma.product.findMany({
                where:   {...PUBLISHED_LIVE, isFeatured: true},
                orderBy: [{sortOrder: 'asc'}, {createdAt: 'desc'}],
                take:    FEATURED_LIMIT,
                include: PRODUCT_CARD_INCLUDE,
            });
            return products.map(toProductCard);
        }
        catch (error)
        {
            this.logger.error('findFeatured → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async findBySlug(slug: string): Promise<ProductDetailEntity>
    {
        try
        {
            const product = await this.prisma.product.findFirst({where: {...PUBLISHED_LIVE, slug}, include: PRODUCT_DETAIL_INCLUDE});
            if (!product) throw new BusinessException(ErrorCode.PROD_001);
            return toProductDetail(product);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`findBySlug → failed slug=${slug}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Si el slug cambió, la tienda responde 301 al nuevo (no se pierde el posicionamiento)
    async findSlugRedirect(oldSlug: string): Promise<{slug: string}>
    {
        try
        {
            const slugRecord = await this.prisma.slugHistory.findFirst({
                where:  {oldSlug, product: PUBLISHED_LIVE},
                select: {product: {select: {slug: true}}},
            });
            if (!slugRecord) throw new BusinessException(ErrorCode.PROD_001);
            return {slug: slugRecord.product.slug};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`findSlugRedirect → failed slug=${oldSlug}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── SEO ─────────────────────────────────────────────────────────────────────

    async findSitemapEntries(): Promise<ProductSitemapEntryEntity[]>
    {
        try
        {
            const products = await this.prisma.product.findMany({
                where:   PUBLISHED_LIVE,
                select:  {slug: true, updatedAt: true, images: {select: {url: true}, orderBy: {sortOrder: 'asc'}, take: 1}},
                orderBy: {updatedAt: 'desc'},
            });
            return products.map(({images, ...product}) => ({...product, imageUrl: images[0]?.url ?? null}));
        }
        catch (error)
        {
            this.logger.error('findSitemapEntries → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // "Lo más pedido": unidades pedidas por WhatsApp (sin cancelados) en los últimos 90 días.
    // Mientras no haya pedidos se completa con los destacados, para que el bloque nunca salga vacío.
    async findTopOrdered(): Promise<ProductCardEntity[]>
    {
        try
        {
            const since         = new Date(Date.now() - TOP_ORDERED_DAYS * 24 * 60 * 60 * 1000);
            const orderedTotals = await this.prisma.whatsAppOrderItem.groupBy({
                by:      ['productId'],
                where:   {order: {status: {not: 'CANCELLED'}, createdAt: {gte: since}}, product: PUBLISHED_LIVE},
                _sum:    {quantity: true},
                orderBy: {_sum: {quantity: 'desc'}},
                take:    TOP_ORDERED_LIMIT,
            });

            const orderedIds      = orderedTotals.map(orderedTotal => orderedTotal.productId);
            const orderedProducts = await this.prisma.product.findMany({where: {...PUBLISHED_LIVE, id: {in: orderedIds}}, include: PRODUCT_CARD_INCLUDE});
            const rankById        = new Map(orderedIds.map((productId, rank) => [productId, rank]));
            orderedProducts.sort((firstProduct, secondProduct) => rankById.get(firstProduct.id)! - rankById.get(secondProduct.id)!);

            const missingCount    = TOP_ORDERED_LIMIT - orderedProducts.length;
            const fillerProducts  = missingCount > 0
                ? await this.prisma.product.findMany({
                    where:   {...PUBLISHED_LIVE, id: {notIn: orderedIds}, stock: {gt: 0}},
                    orderBy: [{isFeatured: 'desc'}, {sortOrder: 'asc'}, {createdAt: 'desc'}],
                    take:    missingCount,
                    include: PRODUCT_CARD_INCLUDE,
                })
                : [];

            return [...orderedProducts, ...fillerProducts].map(toProductCard);
        }
        catch (error)
        {
            this.logger.error('findTopOrdered → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async countPublished(): Promise<{count: number}>
    {
        try
        {
            return {count: await this.prisma.product.count({where: PUBLISHED_LIVE})};
        }
        catch (error)
        {
            this.logger.error('countPublished → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Base de los feeds de Google Merchant, Meta y OpenAI (el frontend los arma en XML o JSONL)
    async findFeedItems(): Promise<ProductFeedItemEntity[]>
    {
        try
        {
            const products = await this.prisma.product.findMany({
                where:   PUBLISHED_LIVE,
                orderBy: {updatedAt: 'desc'},
                select:  {
                    id: true, slug: true, name: true, sku: true, reference: true, gtin: true, brand: true,
                    shortDescription: true, basePrice: true, compareAtPrice: true, stock: true, updatedAt: true,
                    category: {select: {name: true}},
                    images:   {select: {url: true}, orderBy: {sortOrder: 'asc'}, take: 5},
                },
            });

            return products.map(({images, ...product}) => ({
                ...product,
                basePrice:      Number(product.basePrice),
                compareAtPrice: product.compareAtPrice === null ? null : Number(product.compareAtPrice),
                imageUrls:      images.map(productImage => productImage.url),
            }));
        }
        catch (error)
        {
            this.logger.error('findFeedItems → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── PANEL ───────────────────────────────────────────────────────────────────

    async findAdmin(filters: AdminProductFiltersDto): Promise<Paginated<AdminProductCardEntity>>
    {
        try
        {
            const page  = filters.page ?? 1;
            const limit = filters.limit ?? DEFAULT_PAGE_SIZE;
            const where = buildAdminWhere(filters);

            const [products, total] = await this.prisma.$transaction([
                this.prisma.product.findMany({
                    where,
                    orderBy: PRODUCT_ORDER_BY[filters.sort ?? 'newest'],
                    skip:    (page - 1) * limit,
                    take:    limit,
                    include: PRODUCT_CARD_INCLUDE,
                }),
                this.prisma.product.count({where}),
            ]);

            return {data: products.map(product => Object.assign(toProductCard(product), {status: product.status})), total, page, limit};
        }
        catch (error)
        {
            this.logger.error('findAdmin → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Conteos del subtítulo y del filtro de estado (sin la papelera, salvo inTrash)
    async summarizeAdmin(): Promise<ProductCatalogSummary>
    {
        try
        {
            const liveProducts = {deletedAt: null};
            const [total, published, drafts, archived, outOfStock, inTrash] = await this.prisma.$transaction([
                this.prisma.product.count({where: liveProducts}),
                this.prisma.product.count({where: {...liveProducts, status: ProductStatus.PUBLISHED}}),
                this.prisma.product.count({where: {...liveProducts, status: ProductStatus.DRAFT}}),
                this.prisma.product.count({where: {...liveProducts, status: ProductStatus.ARCHIVED}}),
                this.prisma.product.count({where: {...liveProducts, stock: 0}}),
                this.prisma.product.count({where: {deletedAt: {not: null}}}),
            ]);
            return {total, published, drafts, archived, outOfStock, inTrash};
        }
        catch (error)
        {
            this.logger.error('summarizeAdmin → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Incluye borradores y papelera: es la vista de edición
    async findOneAdmin(productId: string): Promise<ProductDetailEntity>
    {
        try
        {
            const product = await this.prisma.product.findUnique({where: {id: productId}, include: PRODUCT_DETAIL_INCLUDE});
            if (!product) throw new BusinessException(ErrorCode.PROD_001);
            return toProductDetail(product);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`findOneAdmin → failed id=${productId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }
}
