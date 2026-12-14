import {buildRuleWhere, readSectionRule} from './section-rule.util.js';

describe('reglas de secciones automáticas', () =>
{
    it('una sección manual o con una regla desconocida no tiene regla', () =>
    {
        expect(readSectionRule(null)).toBeNull();
        expect(readSectionRule({rule: 'volume'})).toBeNull();
        expect(readSectionRule({source: 'auto', rule: 'borrar-todo'})).toBeNull();
    });

    it('completa los valores por defecto y limita la cantidad', () =>
    {
        expect(readSectionRule({source: 'auto', rule: 'volume', limit: 500, categoryId: 'no-es-uuid'}))
            .toEqual({rule: 'volume', sort: 'recommended', categoryId: undefined, limit: 24, stockThreshold: 5});
    });

    it('últimas unidades filtra por el umbral de stock, sin agotados', () =>
    {
        const sectionRule = readSectionRule({source: 'auto', rule: 'low_stock', stockThreshold: 3})!;
        expect(buildRuleWhere(sectionRule)).toEqual({stock: {gt: 0, lte: 3}});
    });
});
