import {Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {parseAttributeFilters} from '../category/attribute-value.util.js';
import type {ProductFiltersDto} from './dto/product-filters.dto.js';
import type {AttributeFacetEntity, CategoryFacetEntity, FacetOptionEntity, PriceRangeEntity, ProductFacetsEntity} from './entities/product-facets.entity.js';
import {buildPublicWhere, SEARCH_MATCH_LIMIT} from './product-where.util.js';
import {SearchService} from '../search/search.service.js';
import {normalizeSearchTerm} from '../search/search-term.util.js';

const MAX_OPTIONS_PER_FACET = 30;

// Copia de los filtros con cambios puntuales (el DTO es una clase: se copia a un objeto plano)
const withOverrides = (filters: ProductFiltersDto, overrides: Partial<ProductFiltersDto>): ProductFiltersDto =>
    Object.assign({}, filters, overrides);

// "ancho:185,rin:15" sin la llave dada → "rin:15"
const withoutAttribute = (rawAttributeFilters: string | undefined, attributeKey: string): string =>
    Object.entries(parseAttributeFilters(rawAttributeFilters))
        .filter(([filterKey]) => filterKey !== attributeKey)
        .map(([filterKey, filterValue]) => `${filterKey}:${filterValue}`)
        .join(',');

// Facetas de la tienda: alimentan la barra de filtros del catálogo
@Injectable()
export class ProductFacetsService
{
    private readonly logger = new Logger(ProductFacetsService.name);

    constructor(
        private readonly prisma:        PrismaService,
        private readonly searchService: SearchService,
    ) {}

    async findFacets(filters: ProductFiltersDto): Promise<ProductFacetsEntity>
    {
        try
        {
            // Con búsqueda, todas las facetas cuentan solo dentro de las coincidencias (sin registrar la búsqueda otra vez)
            const matchingIds = filters.search ? await this.searchService.findRankedProductIds(normalizeSearchTerm(filters.search), SEARCH_MATCH_LIMIT) : undefined;

            const [categories, brands, attributes, priceRange, inStockCount, volumePriceCount] = await Promise.all([
                this.countByCategory(filters, matchingIds),
                this.countByBrand(filters, matchingIds),
                this.countByAttribute(filters, matchingIds),
                this.findPriceRange(filters, matchingIds),
                this.prisma.product.count({where: buildPublicWhere(withOverrides(filters, {inStock: true}), matchingIds)}),
                this.prisma.product.count({where: buildPublicWhere(withOverrides(filters, {hasVolumePrice: true}), matchingIds)}),
            ]);

            return {categories, brands, attributes, priceRange, inStockCount, volumePriceCount};
        }
        catch (error)
        {
            this.logger.error('findFacets → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── FACETAS ─────────────────────────────────────────────────────────────────

    private async countByCategory(filters: ProductFiltersDto, matchingIds: string[] | undefined): Promise<CategoryFacetEntity[]>
    {
        const productCounts = await this.prisma.product.groupBy({
            by:     ['categoryId'],
            where:  buildPublicWhere(withOverrides(filters, {category: undefined, attributes: undefined}), matchingIds),
            _count: {_all: true},
        });
        const countByCategoryId = new Map(productCounts.map(productCount => [productCount.categoryId, productCount._count._all]));

        const categories = await this.prisma.category.findMany({
            where:   {id: {in: [...countByCategoryId.keys()]}, isActive: true, deletedAt: null},
            orderBy: [{sortOrder: 'asc'}, {name: 'asc'}],
            select:  {id: true, slug: true, name: true},
        });

        return categories.map(category => ({slug: category.slug, name: category.name, count: countByCategoryId.get(category.id) ?? 0}));
    }

    private async countByBrand(filters: ProductFiltersDto, matchingIds: string[] | undefined): Promise<FacetOptionEntity[]>
    {
        const productCounts = await this.prisma.product.groupBy({
            by:      ['brand'],
            where:   buildPublicWhere(withOverrides(filters, {brand: undefined}), matchingIds),
            _count:  {_all: true},
            orderBy: {brand: 'asc'},
            take:    MAX_OPTIONS_PER_FACET,
        });

        return productCounts.map(productCount => ({value: productCount.brand, count: productCount._count._all}));
    }

    // Solo con una categoría elegida: los atributos (ancho, rin, viscosidad...) son de cada categoría
    private async countByAttribute(filters: ProductFiltersDto, matchingIds: string[] | undefined): Promise<AttributeFacetEntity[]>
    {
        if (!filters.category) return [];

        const filterableAttributes = await this.prisma.categoryAttribute.findMany({
            where:   {isFilterable: true, category: {slug: filters.category, isActive: true, deletedAt: null}},
            orderBy: {sortOrder: 'asc'},
            select:  {id: true, key: true, name: true, unit: true},
        });

        return Promise.all(filterableAttributes.map(async attribute =>
        {
            const valueCounts = await this.prisma.productAttributeValue.groupBy({
                by:     ['value', 'numberValue'],
                where:  {categoryAttributeId: attribute.id, product: buildPublicWhere(withOverrides(filters, {attributes: withoutAttribute(filters.attributes, attribute.key)}), matchingIds)},
                _count: {_all: true},
            });

            // Los números van de menor a mayor (185, 195, 205); el texto, en orden alfabético
            const options = valueCounts
                .toSorted((first, second) => Number(first.numberValue ?? 0) - Number(second.numberValue ?? 0) || first.value.localeCompare(second.value, 'es'))
                .slice(0, MAX_OPTIONS_PER_FACET)
                .map(valueCount => ({value: valueCount.value, count: valueCount._count._all}));

            return {key: attribute.key, name: attribute.name, unit: attribute.unit, options};
        }));
    }

    private async findPriceRange(filters: ProductFiltersDto, matchingIds: string[] | undefined): Promise<PriceRangeEntity | null>
    {
        const priceBounds = await this.prisma.product.aggregate({
            where: buildPublicWhere(withOverrides(filters, {minPrice: undefined, maxPrice: undefined}), matchingIds),
            _min:  {basePrice: true},
            _max:  {basePrice: true},
        });

        if (priceBounds._min.basePrice === null || priceBounds._max.basePrice === null) return null;
        return {min: Number(priceBounds._min.basePrice), max: Number(priceBounds._max.basePrice)};
    }
}
