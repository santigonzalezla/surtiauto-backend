// ─── PRECIO POR ESCALA ─────────────────────────────────────────────────────────
// basePrice es el precio de 1 unidad. Cada escala baja el precio unitario desde una cantidad mínima:
//   basePrice 12.000 · {minQuantity: 6, unitPrice: 10.500} · {minQuantity: 12, unitPrice: 9.800}
// Funciones puras: las usan el producto (al guardar) y el pedido (al calcular el total).

export interface PriceTierInput
{
    minQuantity: number;
    unitPrice:   number;
}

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

// La siguiente escala que el cliente podría alcanzar ("lleva 2 más y paga 9.800 c/u")
export const findNextPriceTier = (priceTiers: PriceTierInput[], quantity: number): PriceTierInput | null =>
{
    const pendingTiers = priceTiers.filter(priceTier => priceTier.minQuantity > quantity);
    if (pendingTiers.length === 0) return null;

    return pendingTiers.reduce((closestTier, priceTier) => (priceTier.minQuantity < closestTier.minQuantity ? priceTier : closestTier));
};
