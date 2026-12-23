// Conteos del panel de productos ("248 productos · 7 sin stock · 12 borradores")
export interface ProductCatalogSummary
{
    total:      number;
    published:  number;
    drafts:     number;
    archived:   number;
    outOfStock: number;
    inTrash:    number;
}
