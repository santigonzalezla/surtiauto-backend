import {parseAttributeFilters} from '../category/attribute-value.util.js';
import type {AdminProductFiltersDto, ProductFiltersDto, ProductSort} from './dto/product-filters.dto.js';
import {ProductStatus} from './entities/product.entity.js';
import type {ProductOrderByInput, ProductWhereInput} from '../prisma/prisma.types.js';

export const DEFAULT_PAGE_SIZE = 24;

export const PRODUCT_ORDER_BY: Record<ProductSort, ProductOrderByInput[]> = {
    'recommended': [{isFeatured: 'desc'}, {sortOrder: 'asc'}, {createdAt: 'desc'}],
    'price-asc':   [{basePrice: 'asc'}, {id: 'asc'}],
    'price-desc':  [{basePrice: 'desc'}, {id: 'asc'}],
    'newest':      [{createdAt: 'desc'}],
    'name':        [{name: 'asc'}],
};

// Cada filtro de atributo exige que el producto tenga ese valor (AND entre atributos)
const buildAttributeConditions = (rawAttributeFilters: string | undefined): ProductWhereInput[] =>
    Object.entries(parseAttributeFilters(rawAttributeFilters)).map(([attributeKey, attributeValue]) => ({
        attributeValues: {some: {value: {equals: attributeValue, mode: 'insensitive'}, categoryAttribute: {key: attributeKey}}},
    }));

// "Michelin, Pirelli" → ['Michelin', 'Pirelli'] (máximo 20 marcas)
export const parseBrandFilter = (rawBrands: string | undefined): string[] =>
    (rawBrands ?? '').split(',').map(brandName => brandName.trim()).filter(Boolean).slice(0, 20);

// Varias marcas se combinan con OR: "Michelin o Pirelli"
const buildBrandCondition = (rawBrands: string | undefined): ProductWhereInput[] =>
{
    const brandNames = parseBrandFilter(rawBrands);
    if (brandNames.length === 0) return [];
    return [{OR: brandNames.map(brandName => ({brand: {equals: brandName, mode: 'insensitive' as const}}))}];
};

const buildPriceCondition = (filters: ProductFiltersDto): ProductWhereInput[] =>
{
    if (filters.minPrice === undefined && filters.maxPrice === undefined) return [];
    return [{basePrice: {...(filters.minPrice !== undefined && {gte: filters.minPrice}), ...(filters.maxPrice !== undefined && {lte: filters.maxPrice})}}];
};

// Filtros que comparten la tienda y el panel
const buildCatalogWhere = (filters: ProductFiltersDto): ProductWhereInput => ({
    AND: [...buildAttributeConditions(filters.attributes), ...buildBrandCondition(filters.brand), ...buildPriceCondition(filters)],
    ...(filters.category       && {category: {slug: filters.category}}),
    ...(filters.inStock        && {stock: {gt: 0}}),
    ...(filters.hasVolumePrice && {priceTiers: {some: {}}}),
    ...((filters.make || filters.model || filters.year) && {
        fitments: {
            some: {
                ...(filters.make  && {make:  {equals: filters.make,  mode: 'insensitive'}}),
                ...(filters.model && {model: {equals: filters.model, mode: 'insensitive'}}),
                ...(filters.year  && {yearFrom: {lte: filters.year}, yearTo: {gte: filters.year}}),
            },
        },
    }),
});

// Tope de coincidencias de una búsqueda que se cruzan con los filtros del catálogo
export const SEARCH_MATCH_LIMIT = 500;

// La tienda solo ve lo publicado, vivo y en categorías activas.
// matchingIds: resultado de la búsqueda de texto (pg_trgm), si la hay.
export const buildPublicWhere = (filters: ProductFiltersDto, matchingIds?: string[]): ProductWhereInput => ({
    ...buildCatalogWhere(filters),
    ...(matchingIds && {id: {in: matchingIds}}),
    status:    ProductStatus.PUBLISHED,
    deletedAt: null,
    category:  {isActive: true, deletedAt: null, ...(filters.category && {slug: filters.category})},
});

export const buildAdminWhere = (filters: AdminProductFiltersDto): ProductWhereInput => ({
    ...buildCatalogWhere(filters),
    ...(filters.status && {status: filters.status}),
    ...(filters.outOfStock && {stock: 0}),
    deletedAt: filters.inTrash ? {not: null} : null,
    ...(filters.search && {
        OR: [
            {name:      {contains: filters.search, mode: 'insensitive'}},
            {sku:       {contains: filters.search, mode: 'insensitive'}},
            {reference: {contains: filters.search, mode: 'insensitive'}},
        ],
    }),
});
