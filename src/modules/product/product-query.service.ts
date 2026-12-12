import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import type {Paginated} from '../../interfaces/Paginated.js';
import type {AdminProductFiltersDto, ProductFiltersDto} from './dto/product-filters.dto.js';
import {ProductStatus, type AdminProductCardEntity, type ProductCardEntity, type ProductDetailEntity, type ProductFeedItemEntity, type ProductSitemapEntryEntity} from './entities/product.entity.js';
import {PRODUCT_CARD_INCLUDE, PRODUCT_DETAIL_INCLUDE, toProductCard, toProductDetail} from './product.mapper.js';
import {buildAdminWhere, buildPublicWhere, DEFAULT_PAGE_SIZE, PRODUCT_ORDER_BY} from './product-where.util.js';

const FEATURED_LIMIT = 12;
const PUBLISHED_LIVE = {status: ProductStatus.PUBLISHED, deletedAt: null, category: {isActive: true, deletedAt: null}};

// Lecturas del catálogo: tienda, SEO (sitemap, conteo, feed) y panel
@Injectable()
export class ProductQueryService
{
    private readonly logger = new Logger(ProductQueryService.name);

    constructor(private readonly prisma: PrismaService) {}

    // ─── TIENDA ──────────────────────────────────────────────────────────────────

    async findPublic(filters: ProductFiltersDto): Promise<Paginated<ProductCardEntity>>
    {
        try
        {
            const page  = filters.page ?? 1;
            const limit = filters.limit ?? DEFAULT_PAGE_SIZE;
            const where = buildPublicWhere(filters);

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
        catch (error)
        {
            this.logger.error('findPublic → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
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
            return await this.prisma.product.findMany({where: PUBLISHED_LIVE, select: {slug: true, updatedAt: true}, orderBy: {updatedAt: 'desc'}});
        }
        catch (error)
        {
            this.logger.error('findSitemapEntries → failed', error as Error);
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
