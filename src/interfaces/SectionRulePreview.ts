import type {ProductCardEntity} from '../modules/product/entities/product.entity.js';

// Lo que hoy traería una sección automática con su regla
export interface SectionRulePreview
{
    total:    number;
    products: ProductCardEntity[];
}
