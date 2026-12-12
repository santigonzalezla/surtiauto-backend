import type {AttributeType, ProductStatus} from '../../../../generated/prisma/client.js';

// Forma pública del producto. Los precios salen como number (COP sin decimales), nunca como Decimal.

export interface PriceTierEntity
{
    minQuantity: number;
    unitPrice:   number;
}

export interface ProductImageEntity
{
    id:        string;
    url:       string;
    alt:       string;
    width:     number;
    height:    number;
    sortOrder: number;
}

export interface ProductAttributeEntity
{
    categoryAttributeId: string;
    key:                 string;
    name:                string;
    type:                AttributeType;
    unit:                string | null;
    options:             string[];
    isRequired:          boolean;
    value:               string | null;
}

export interface ProductCardEntity
{
    id:             string;
    slug:           string;
    name:           string;
    sku:            string;
    brand:          string;
    basePrice:      number;
    compareAtPrice: number | null;
    stock:          number;
    isInStock:      boolean;
    priceTiers:     PriceTierEntity[];
    mainImage:      ProductImageEntity | null;
    category:       {slug: string; name: string};
}

export interface ProductDetailEntity extends ProductCardEntity
{
    status:           ProductStatus;
    reference:        string | null;
    gtin:             string | null;
    shortDescription: string;
    description:      string | null;
    isFeatured:       boolean;
    sortOrder:        number;
    images:           ProductImageEntity[];
    // Atributos de la categoría con el valor de este producto (null si aún no lo tiene)
    attributes:       ProductAttributeEntity[];
    fitments:         {make: string; model: string; yearFrom: number; yearTo: number; engine: string | null; position: string | null}[];
    faqs:             {question: string; answer: string}[];
    categoryId:       string;
    updatedAt:        Date;
}
