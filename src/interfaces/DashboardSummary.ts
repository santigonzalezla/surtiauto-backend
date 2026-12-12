export interface DashboardSummary
{
    products:           {published: number; draft: number; archived: number; trash: number; withoutImages: number; outOfStock: number; lowStock: number};
    categories:         number;
    orders:             {pending: number; confirmedLast30Days: number; revenueLast30Days: number};
    // Lo que la gente busca y no encuentra: guía para ampliar el catálogo
    topMissingSearches: {term: string; count: number}[];
}
