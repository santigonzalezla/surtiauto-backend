import type {AttributeType} from '../modules/category/entities/category-attribute.entity.js';

// Lo mínimo del atributo que se necesita para validar un valor
export interface AttributeDefinition
{
    name:    string;
    type:    AttributeType;
    options: string[];
}

// Valor listo para guardar: el texto visible y, si es NUMBER, el número para filtrar por rango
export interface NormalizedAttributeValue
{
    value:       string;
    numberValue: number | null;
}

// Filtro de la tienda: atributo filtrable con los valores que de verdad tienen los productos publicados
export interface CategoryFilter
{
    key:    string;
    name:   string;
    type:   AttributeType;
    unit:   string | null;
    values: string[];
}
