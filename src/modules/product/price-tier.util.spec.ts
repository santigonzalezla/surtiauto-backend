import {arePriceTiersValid, describeAppliedTier, findNextPriceTier, resolveUnitPrice} from './price-tier.util.js';

const basePrice  = 12_000;
const priceTiers = [{minQuantity: 12, unitPrice: 9_800}, {minQuantity: 6, unitPrice: 10_500}];

describe('price-tier.util', () =>
{
    describe('resolveUnitPrice', () =>
    {
        it('usa basePrice por debajo de la primera escala', () =>
        {
            expect(resolveUnitPrice(basePrice, priceTiers, 5)).toBe(12_000);
        });

        it('aplica la escala exacta al alcanzar la cantidad mínima', () =>
        {
            expect(resolveUnitPrice(basePrice, priceTiers, 6)).toBe(10_500);
        });

        it('aplica la escala más alta alcanzada aunque vengan desordenadas', () =>
        {
            expect(resolveUnitPrice(basePrice, priceTiers, 40)).toBe(9_800);
        });

        it('sin escalas siempre es basePrice', () =>
        {
            expect(resolveUnitPrice(basePrice, [], 100)).toBe(12_000);
        });
    });

    describe('arePriceTiersValid', () =>
    {
        it('acepta escalas crecientes en cantidad y decrecientes en precio', () =>
        {
            expect(arePriceTiersValid(basePrice, priceTiers)).toBe(true);
        });

        it('rechaza una escala desde 1 unidad (eso es basePrice)', () =>
        {
            expect(arePriceTiersValid(basePrice, [{minQuantity: 1, unitPrice: 11_000}])).toBe(false);
        });

        it('rechaza cantidades repetidas', () =>
        {
            expect(arePriceTiersValid(basePrice, [{minQuantity: 6, unitPrice: 10_500}, {minQuantity: 6, unitPrice: 10_000}])).toBe(false);
        });

        it('rechaza una escala que no baja el precio', () =>
        {
            expect(arePriceTiersValid(basePrice, [{minQuantity: 6, unitPrice: 12_000}])).toBe(false);
        });
    });

    describe('findNextPriceTier', () =>
    {
        it('devuelve la escala más cercana por alcanzar', () =>
        {
            expect(findNextPriceTier(priceTiers, 7)).toEqual({minQuantity: 12, unitPrice: 9_800});
        });

        it('devuelve null si ya alcanzó la última', () =>
        {
            expect(findNextPriceTier(priceTiers, 12)).toBeNull();
        });
    });

    describe('describeAppliedTier', () =>
    {
        it('da el rango de la escala aplicada, incluido el del precio base', () =>
        {
            expect(describeAppliedTier(priceTiers, 3)).toEqual({minQuantity: 1, maxQuantity: 5});
            expect(describeAppliedTier(priceTiers, 7)).toEqual({minQuantity: 6, maxQuantity: 11});
            expect(describeAppliedTier(priceTiers, 40)).toEqual({minQuantity: 12, maxQuantity: null});
        });

        it('un producto sin escalas no tiene rango', () =>
        {
            expect(describeAppliedTier([], 3)).toBeNull();
        });
    });
});
