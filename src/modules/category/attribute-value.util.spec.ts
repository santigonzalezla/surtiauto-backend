import {normalizeAttributeValue, parseAttributeFilters} from './attribute-value.util.js';
import {AttributeType} from './entities/category-attribute.entity.js';

const widthAttribute = {name: 'Ancho', type: AttributeType.NUMBER, options: []};
const typeAttribute  = {name: 'Tipo', type: AttributeType.SELECT, options: ['Radial', 'Convencional']};
const tubeAttribute  = {name: 'Sin neumático', type: AttributeType.BOOLEAN, options: []};

describe('attribute-value.util', () =>
{
    it('normaliza números con coma decimal', () =>
    {
        expect(normalizeAttributeValue(widthAttribute, '185,5')).toEqual({value: '185.5', numberValue: 185.5});
    });

    it('rechaza texto en un atributo numérico', () =>
    {
        expect(normalizeAttributeValue(widthAttribute, 'ancho')).toBeNull();
    });

    it('acepta una opción sin importar mayúsculas y guarda la original', () =>
    {
        expect(normalizeAttributeValue(typeAttribute, 'radial')).toEqual({value: 'Radial', numberValue: null});
    });

    it('rechaza una opción que no existe', () =>
    {
        expect(normalizeAttributeValue(typeAttribute, 'Diagonal')).toBeNull();
    });

    it('convierte booleanos a Sí o No', () =>
    {
        expect(normalizeAttributeValue(tubeAttribute, 'true')?.value).toBe('Sí');
    });

    it('rechaza valores vacíos', () =>
    {
        expect(normalizeAttributeValue(typeAttribute, '   ')).toBeNull();
    });

    it('lee los filtros de la URL', () =>
    {
        expect(parseAttributeFilters('ancho:185, rin:15,roto')).toEqual({ancho: '185', rin: '15'});
    });
});
