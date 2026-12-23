import type {ProductAttributeEntity, ProductCardEntity, ProductDetailEntity, ProductImageEntity} from './entities/product.entity.js';
import type {DecimalValue, ProductInclude, ProductPayload} from '../prisma/prisma.types.js';

// ─── INCLUDES ──────────────────────────────────────────────────────────────────

const IMAGE_SELECT = {id: true, url: true, alt: true, width: true, height: true, sortOrder: true} as const;

export const PRODUCT_CARD_INCLUDE = {
    category:   {select: {slug: true, name: true}},
    priceTiers: {select: {minQuantity: true, unitPrice: true}, orderBy: {minQuantity: 'asc'}},
    images:     {select: IMAGE_SELECT, orderBy: {sortOrder: 'asc'}, take: 1},
} satisfies ProductInclude;

export const PRODUCT_DETAIL_INCLUDE = {
    priceTiers: {select: {minQuantity: true, unitPrice: true}, orderBy: {minQuantity: 'asc'}},
    images:     {select: IMAGE_SELECT, orderBy: {sortOrder: 'asc'}},
    attributeValues: {select: {categoryAttributeId: true, value: true}},
    category:   {select: {slug: true, name: true, attributes: {orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]}}},
    fitments:   {select: {make: true, model: true, yearFrom: true, yearTo: true, engine: true, position: true}, orderBy: [{make: 'asc'}, {model: 'asc'}, {yearFrom: 'asc'}]},
} satisfies ProductInclude;

type ProductCardRecord   = ProductPayload<typeof PRODUCT_CARD_INCLUDE>;
type ProductDetailRecord = ProductPayload<typeof PRODUCT_DETAIL_INCLUDE>;

// ─── MAPPERS ───────────────────────────────────────────────────────────────────

const toNullableNumber = (decimalValue: DecimalValue | null): number | null =>
    (decimalValue === null ? null : Number(decimalValue));

const toPriceTiers = (product: ProductCardRecord | ProductDetailRecord) =>
    product.priceTiers.map(priceTier => ({minQuantity: priceTier.minQuantity, unitPrice: Number(priceTier.unitPrice)}));

export const toProductCard = (product: ProductCardRecord | ProductDetailRecord): ProductCardEntity => ({
    id:               product.id,
    slug:             product.slug,
    name:             product.name,
    sku:              product.sku,
    brand:            product.brand,
    shortDescription: product.shortDescription,
    basePrice:        Number(product.basePrice),
    compareAtPrice:   toNullableNumber(product.compareAtPrice),
    stock:            product.stock,
    isInStock:        product.stock > 0,
    priceTiers:       toPriceTiers(product),
    mainImage:        (product.images[0] as ProductImageEntity | undefined) ?? null,
    category:         {slug: product.category.slug, name: product.category.name},
});

// Todos los atributos de la categoría, cada uno con el valor del producto si lo tiene
const toProductAttributes = (product: ProductDetailRecord): ProductAttributeEntity[] =>
{
    const valueByAttributeId = new Map(product.attributeValues.map(attributeValue => [attributeValue.categoryAttributeId, attributeValue.value]));

    return product.category.attributes.map(categoryAttribute => ({
        categoryAttributeId: categoryAttribute.id,
        key:                 categoryAttribute.key,
        name:                categoryAttribute.name,
        type:                categoryAttribute.type,
        unit:                categoryAttribute.unit,
        options:             categoryAttribute.options,
        isRequired:          categoryAttribute.isRequired,
        value:               valueByAttributeId.get(categoryAttribute.id) ?? null,
    }));
};

// La ficha es la tarjeta más el detalle (los objetos son planos: Object.assign no pierde nada)
export const toProductDetail = (product: ProductDetailRecord): ProductDetailEntity => Object.assign(toProductCard(product), {
    status:           product.status,
    reference:        product.reference,
    gtin:             product.gtin,
    shortDescription: product.shortDescription,
    description:      product.description,
    isFeatured:       product.isFeatured,
    sortOrder:        product.sortOrder,
    images:           product.images,
    attributes:       toProductAttributes(product),
    fitments:         product.fitments,
    faqs:             Array.isArray(product.faqs) ? (product.faqs as {question: string; answer: string}[]) : [],
    categoryId:       product.categoryId,
    updatedAt:        product.updatedAt,
    deletedAt:        product.deletedAt,
});
