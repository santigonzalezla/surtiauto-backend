import {SectionType, type Prisma, type Section} from '../../../../generated/prisma/client.js';
import type {ProductCardEntity} from '../../product/entities/product.entity.js';

export {SectionType};

export class SectionEntity implements Section
{
    id:        string;
    numId:     number;
    type:      SectionType;
    title:     string;
    subtitle:  string | null;
    settings:  Prisma.JsonValue | null;
    startsAt:  Date | null;
    endsAt:    Date | null;
    sortOrder: number;
    isActive:  boolean;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

// Bloque del inicio con sus productos ya en forma de tarjeta
export class SectionWithProductsEntity extends SectionEntity
{
    products: ProductCardEntity[];
}
