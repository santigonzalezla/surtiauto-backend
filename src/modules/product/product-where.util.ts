import {Prisma, ProductStatus} from '../../../generated/prisma/client.js';
import {parseAttributeFilters} from '../category/attribute-value.util.js';
import type {AdminProductFiltersDto, ProductFiltersDto, ProductSort} from './dto/product-filters.dto.js';

export const DEFAULT_PAGE_SIZE = 24;

export const PRODUCT_ORDER_BY: Record<ProductSort, Prisma.ProductOrderByWithRelationInput[]> = {
    'recommended': [{isFeatured: 'desc'}, {sortOrder: 'asc'}, {createdAt: 'desc'}],
    'price-asc':   [{basePrice: 'asc'}, {id: 'asc'}],
    'price-desc':  [{basePrice: 'desc'}, {id: 'asc'}],
    'newest':      [{createdAt: 'desc'}],
    'name':        [{name: 'asc'}],
};

// Cada filtro de atributo exige que el producto tenga ese valor (AND entre atributos)
const buildAttributeConditions = (rawAttributeFilters: string | undefined): Prisma.ProductWhereInput[] =>
    Object.entries(parseAttributeFilters(rawAttributeFilters)).map(([attributeKey, attributeValue]) => ({
        attributeValues: {some: {value: {equals: attributeValue, mode: 'insensitive'}, categoryAttribute: {key: attributeKey}}},
    }));

// Filtros que comparten la tienda y el panel
const buildCatalogWhere = (filters: ProductFiltersDto): Prisma.ProductWhereInput => ({
    AND: buildAttributeConditions(filters.attributes),
    ...(filters.category && {category: {slug: filters.category}}),
    ...(filters.brand    && {brand: {equals: filters.brand, mode: 'insensitive'}}),
    ...(filters.inStock  && {stock: {gt: 0}}),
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

// La tienda solo ve lo publicado, vivo y en categorías activas
export const buildPublicWhere = (filters: ProductFiltersDto): Prisma.ProductWhereInput => ({
    ...buildCatalogWhere(filters),
    status:    ProductStatus.PUBLISHED,
    deletedAt: null,
    category:  {isActive: true, deletedAt: null, ...(filters.category && {slug: filters.category})},
});

export const buildAdminWhere = (filters: AdminProductFiltersDto): Prisma.ProductWhereInput => ({
    ...buildCatalogWhere(filters),
    ...(filters.status && {status: filters.status}),
    deletedAt: filters.inTrash ? {not: null} : null,
    ...(filters.search && {
        OR: [
            {name:      {contains: filters.search, mode: 'insensitive'}},
            {sku:       {contains: filters.search, mode: 'insensitive'}},
            {reference: {contains: filters.search, mode: 'insensitive'}},
        ],
    }),
});
