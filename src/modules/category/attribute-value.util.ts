import {AttributeType} from '../../../generated/prisma/client.js';

// ─── VALORES DE ATRIBUTOS DE CATEGORÍA ─────────────────────────────────────────
// El valor llega siempre como texto desde el panel y se normaliza según el tipo del atributo.

export interface AttributeDefinition
{
    name:    string;
    type:    AttributeType;
    options: string[];
}

export interface NormalizedAttributeValue
{
    value:       string;
    numberValue: number | null;
}

const BOOLEAN_VALUES: Record<string, string> = {true: 'Sí', false: 'No', 'sí': 'Sí', si: 'Sí', no: 'No'};

// Devuelve el valor normalizado, o null si no es válido para el tipo
export const normalizeAttributeValue = (definition: AttributeDefinition, rawValue: string): NormalizedAttributeValue | null =>
{
    const trimmedValue = rawValue.trim();
    if (trimmedValue === '') return null;

    switch (definition.type)
    {
        case AttributeType.NUMBER:
        {
            const numberValue = Number(trimmedValue.replace(',', '.'));
            if (!Number.isFinite(numberValue) || Math.abs(numberValue) >= 1e10) return null;
            return {value: String(numberValue), numberValue};
        }
        case AttributeType.SELECT:
        {
            // Se compara sin mayúsculas, pero se guarda la opción tal como la escribió el cliente
            const matchingOption = definition.options.find(option => option.toLowerCase() === trimmedValue.toLowerCase());
            return matchingOption ? {value: matchingOption, numberValue: null} : null;
        }
        case AttributeType.BOOLEAN:
        {
            const booleanLabel = BOOLEAN_VALUES[trimmedValue.toLowerCase()];
            return booleanLabel ? {value: booleanLabel, numberValue: null} : null;
        }
        default:
            return trimmedValue.length <= 120 ? {value: trimmedValue, numberValue: null} : null;
    }
};

// "ancho:185,rin:15" (query de la tienda) → {ancho: '185', rin: '15'}
export const parseAttributeFilters = (rawFilters: string | undefined): Record<string, string> =>
{
    if (!rawFilters) return {};

    const filterPairs = rawFilters.split(',').slice(0, 10).map(filterPair => filterPair.split(':').map(part => part.trim()));
    return Object.fromEntries(filterPairs.filter(([attributeKey, attributeValue]) => attributeKey && attributeValue));
};
