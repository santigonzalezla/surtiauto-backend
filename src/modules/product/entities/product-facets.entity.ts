// ─── FACETAS DEL CATÁLOGO ──────────────────────────────────────────────────────
// Opciones de cada filtro con cuántos productos quedarían al elegirla.
// Cada faceta ignora su propio filtro: así se puede marcar una segunda marca sin que la lista se vacíe.

export class FacetOptionEntity
{
    value: string;
    count: number;
}

export class CategoryFacetEntity
{
    slug:  string;
    name:  string;
    count: number;
}

export class AttributeFacetEntity
{
    key:     string;
    name:    string;
    unit:    string | null;
    options: FacetOptionEntity[];
}

export class PriceRangeEntity
{
    min: number;
    max: number;
}

export class ProductFacetsEntity
{
    categories:       CategoryFacetEntity[];
    brands:           FacetOptionEntity[];
    attributes:       AttributeFacetEntity[];
    priceRange:       PriceRangeEntity | null;
    inStockCount:     number;
    volumePriceCount: number;
}
