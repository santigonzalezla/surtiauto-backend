import {ProductStatus, type Fitment, type PriceTier, type Prisma, type Product, type ProductImage} from '../../../../generated/prisma/client.js';
import type {CategoryAttributeEntity} from '../../category/entities/category-attribute.entity.js';

export {ProductStatus};

// ─── MODELOS ───────────────────────────────────────────────────────────────────

export class ProductEntity implements Product
{
    id:               string;
    numId:            number;
    categoryId:       string;
    name:             string;
    slug:             string;
    sku:              string;
    reference:        string | null;
    gtin:             string | null;
    brand:            string;
    shortDescription: string;
    description:      string | null;
    status:           ProductStatus;
    basePrice:        Prisma.Decimal;
    compareAtPrice:   Prisma.Decimal | null;
    stock:            number;
    isFeatured:       boolean;
    sortOrder:        number;
    faqs:             Prisma.JsonValue | null;
    deletedAt:        Date | null;
    createdAt:        Date;
    updatedAt:        Date;
}

export class PriceTierEntity implements Pick<PriceTier, 'minQuantity'>
{
    minQuantity: number;
    unitPrice:   number;   // COP sin decimales: la API nunca expone Decimal
}

export class ProductImageEntity implements Pick<ProductImage, 'id' | 'url' | 'alt' | 'width' | 'height' | 'sortOrder'>
{
    id:        string;
    url:       string;
    alt:       string;
    width:     number;
    height:    number;
    sortOrder: number;
}

export class FitmentEntity implements Pick<Fitment, 'make' | 'model' | 'yearFrom' | 'yearTo' | 'engine' | 'position'>
{
    make:     string;
    model:    string;
    yearFrom: number;
    yearTo:   number;
    engine:   string | null;
    position: string | null;
}

// Atributo de la categoría con el valor de este producto (null si aún no lo tiene)
export class ProductAttributeEntity implements Pick<CategoryAttributeEntity, 'key' | 'name' | 'type' | 'unit' | 'options' | 'isRequired'>
{
    categoryAttributeId: string;
    key:                 string;
    name:                string;
    type:                CategoryAttributeEntity['type'];
    unit:                string | null;
    options:             string[];
    isRequired:          boolean;
    value:               string | null;
}

export class ProductFaqEntity
{
    question: string;
    answer:   string;
}

// ─── FORMAS PÚBLICAS ───────────────────────────────────────────────────────────
// Los precios salen como number (COP sin decimales), nunca como Decimal.

export class ProductCardEntity implements Pick<ProductEntity, 'id' | 'slug' | 'name' | 'sku' | 'brand' | 'shortDescription' | 'stock'>
{
    id:               string;
    slug:             string;
    name:             string;
    sku:              string;
    brand:            string;
    shortDescription: string;
    basePrice:        number;
    compareAtPrice:   number | null;
    stock:            number;
    isInStock:        boolean;
    priceTiers:       PriceTierEntity[];
    mainImage:        ProductImageEntity | null;
    category:         {slug: string; name: string};
}

export class ProductDetailEntity extends ProductCardEntity
    implements Pick<ProductEntity, 'status' | 'reference' | 'gtin' | 'description' | 'isFeatured' | 'sortOrder' | 'categoryId' | 'updatedAt'>
{
    status:           ProductStatus;
    reference:        string | null;
    gtin:             string | null;
    description:      string | null;
    isFeatured:       boolean;
    sortOrder:        number;
    categoryId:       string;
    updatedAt:        Date;
    deletedAt:        Date | null;   // en la papelera: el panel ofrece restaurar en vez de editar
    images:           ProductImageEntity[];
    attributes:       ProductAttributeEntity[];
    fitments:         FitmentEntity[];
    faqs:             ProductFaqEntity[];
}

// ─── SEO ───────────────────────────────────────────────────────────────────────

export class ProductSitemapEntryEntity implements Pick<ProductEntity, 'slug' | 'updatedAt'>
{
    slug:      string;
    updatedAt: Date;
    imageUrl:  string | null;   // foto principal: va en el sitemap para Google Imágenes
}

// Base de los feeds de Google Merchant, Meta y OpenAI (el frontend los arma en XML o JSONL)
export class ProductFeedItemEntity implements Pick<ProductEntity, 'id' | 'slug' | 'name' | 'sku' | 'reference' | 'gtin' | 'brand' | 'shortDescription' | 'stock' | 'updatedAt'>
{
    id:               string;
    slug:             string;
    name:             string;
    sku:              string;
    reference:        string | null;
    gtin:             string | null;
    brand:            string;
    shortDescription: string;
    basePrice:        number;
    compareAtPrice:   number | null;
    stock:            number;
    updatedAt:        Date;
    category:         {name: string};
    imageUrls:        string[];
}

// ─── PANEL ─────────────────────────────────────────────────────────────────────

// Listado del panel: la tarjeta más su estado
export class AdminProductCardEntity extends ProductCardEntity implements Pick<ProductEntity, 'status'>
{
    status: ProductStatus;
}
