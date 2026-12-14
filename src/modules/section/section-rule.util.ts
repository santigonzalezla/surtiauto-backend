import type {JsonValue, ProductOrderByInput, ProductWhereInput} from '../prisma/prisma.types.js';

// Secciones automáticas: en lugar de productos elegidos a mano, una regla los escoge cada vez que
// se arma el inicio. La regla vive en los ajustes de la sección ({source: 'auto', rule, ...}).

export const SECTION_RULES      = ['volume', 'low_stock', 'featured', 'newest'] as const;
export const SECTION_RULE_SORTS = ['recommended', 'newest', 'price_asc', 'stock_asc'] as const;

export type SectionRuleName = typeof SECTION_RULES[number];
export type SectionRuleSort = typeof SECTION_RULE_SORTS[number];

export interface SectionRule
{
    rule:           SectionRuleName;
    sort:           SectionRuleSort;
    categoryId?:    string;
    limit:          number;
    stockThreshold: number;
}

export const DEFAULT_RULE_LIMIT     = 8;
export const MAX_RULE_LIMIT         = 24;
export const DEFAULT_STOCK_THRESHOLD = 5;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const clampInteger = (rawValue: unknown, fallback: number, min: number, max: number): number =>
    (typeof rawValue === 'number' && Number.isInteger(rawValue) ? Math.min(Math.max(rawValue, min), max) : fallback);

const isOneOf = <Option extends string>(options: readonly Option[], rawValue: unknown): rawValue is Option =>
    typeof rawValue === 'string' && (options as readonly string[]).includes(rawValue);

// Ajustes de una sección → su regla, o null si la sección es manual (o la regla no se entiende)
export const readSectionRule = (settings: JsonValue | null): SectionRule | null =>
{
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return null;
    if (settings.source !== 'auto' || !isOneOf(SECTION_RULES, settings.rule)) return null;

    return {
        rule:           settings.rule,
        sort:           isOneOf(SECTION_RULE_SORTS, settings.sort) ? settings.sort : 'recommended',
        categoryId:     typeof settings.categoryId === 'string' && UUID_PATTERN.test(settings.categoryId) ? settings.categoryId : undefined,
        limit:          clampInteger(settings.limit, DEFAULT_RULE_LIMIT, 1, MAX_RULE_LIMIT),
        stockThreshold: clampInteger(settings.stockThreshold, DEFAULT_STOCK_THRESHOLD, 1, 50),
    };
};

// Filtro propio de la regla (el de "publicado y vivo" lo agrega quien consulta)
export const buildRuleWhere = (sectionRule: SectionRule): ProductWhereInput =>
{
    const categoryFilter: ProductWhereInput = sectionRule.categoryId ? {categoryId: sectionRule.categoryId} : {};

    switch (sectionRule.rule)
    {
        case 'volume':    return {...categoryFilter, stock: {gt: 0}, priceTiers: {some: {}}};
        case 'low_stock': return {...categoryFilter, stock: {gt: 0, lte: sectionRule.stockThreshold}};
        case 'featured':  return {...categoryFilter, stock: {gt: 0}, isFeatured: true};
        case 'newest':    return {...categoryFilter, stock: {gt: 0}};
    }
};

export const buildRuleOrderBy = (sectionRule: SectionRule): ProductOrderByInput[] =>
{
    switch (sectionRule.sort)
    {
        case 'newest':      return [{createdAt: 'desc'}];
        case 'price_asc':   return [{basePrice: 'asc'}];
        case 'stock_asc':   return [{stock: 'asc'}, {createdAt: 'desc'}];
        case 'recommended': return [{isFeatured: 'desc'}, {sortOrder: 'asc'}, {createdAt: 'desc'}];
    }
};
