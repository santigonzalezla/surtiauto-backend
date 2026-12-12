import type {Category} from '../../../../generated/prisma/client.js';

export class CategoryEntity implements Category
{
    id:          string;
    numId:       number;
    name:        string;
    slug:        string;
    description: string | null;
    introText:   string | null;
    imageUrl:    string | null;
    sortOrder:   number;
    isActive:    boolean;
    deletedAt:   Date | null;
    createdAt:   Date;
    updatedAt:   Date;
}

// Menú de la tienda y listado del panel: con cuántos productos tiene
export class CategoryWithCountEntity extends CategoryEntity
{
    productCount: number;
}
