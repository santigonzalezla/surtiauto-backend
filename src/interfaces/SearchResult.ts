import type {ProductCardEntity} from '../modules/product/entities/product.entity.js';

// Resultado de la búsqueda: sin paginar, ordenado por relevancia
export interface SearchResult
{
    data:  ProductCardEntity[];
    total: number;
}
