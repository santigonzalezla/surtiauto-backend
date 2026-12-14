import type {PriceTierInput} from '../../interfaces/PriceTierInput.js';
// ─── PRECIO POR ESCALA ─────────────────────────────────────────────────────────
// basePrice es el precio de 1 unidad. Cada escala baja el precio unitario desde una cantidad mínima:
//   basePrice 12.000 · {minQuantity: 6, unitPrice: 10.500} · {minQuantity: 12, unitPrice: 9.800}
// Funciones puras: las usan el producto (al guardar) y el pedido (al calcular el total).

// true si las escalas son coherentes: desde 2 unidades, sin cantidades repetidas
// y con precio estrictamente menor que el anterior (incluido basePrice)
export const arePriceTiersValid = (basePrice: number, priceTiers: PriceTierInput[]): boolean =>
{
    const sortedTiers = [...priceTiers].sort((firstTier, secondTier) => firstTier.minQuantity - secondTier.minQuantity);
    let previousQuantity = 1;
    let previousPrice    = basePrice;

    for (const priceTier of sortedTiers)
    {
        if (priceTier.minQuantity <= previousQuantity) return false;
        if (priceTier.unitPrice >= previousPrice)      return false;
        previousQuantity = priceTier.minQuantity;
        previousPrice    = priceTier.unitPrice;
    }

    return true;
};

// Precio unitario para una cantidad: la escala más alta que la cantidad alcanza, o basePrice
export const resolveUnitPrice = (basePrice: number, priceTiers: PriceTierInput[], quantity: number): number =>
{
    const reachedTiers = priceTiers.filter(priceTier => quantity >= priceTier.minQuantity);
    if (reachedTiers.length === 0) return basePrice;

    return reachedTiers.reduce((bestTier, priceTier) => (priceTier.minQuantity > bestTier.minQuantity ? priceTier : bestTier)).unitPrice;
};

// Rango de cantidades de la escala que se aplicó ("Escala 4–7", "Escala 12+"; sin escalas, null).
// Por debajo de la primera escala el rango es 1 a (primera − 1): el precio base también es una escala.
export const describeAppliedTier = (priceTiers: PriceTierInput[], quantity: number): {minQuantity: number; maxQuantity: number | null} | null =>
{
    if (priceTiers.length === 0) return null;

    const tierStarts  = [1, ...priceTiers.map(priceTier => priceTier.minQuantity)].sort((first, second) => first - second);
    const appliedFrom = tierStarts.filter(tierStart => quantity >= tierStart).at(-1) ?? 1;
    const nextStart   = tierStarts.find(tierStart => tierStart > appliedFrom);
    return {minQuantity: appliedFrom, maxQuantity: nextStart ? nextStart - 1 : null};
};

// La siguiente escala que el cliente podría alcanzar ("lleva 2 más y paga 9.800 c/u")
export const findNextPriceTier = (priceTiers: PriceTierInput[], quantity: number): PriceTierInput | null =>
{
    const pendingTiers = priceTiers.filter(priceTier => priceTier.minQuantity > quantity);
    if (pendingTiers.length === 0) return null;

    return pendingTiers.reduce((closestTier, priceTier) => (priceTier.minQuantity < closestTier.minQuantity ? priceTier : closestTier));
};
