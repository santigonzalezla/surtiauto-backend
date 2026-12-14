// Conteos de la bandeja de pedidos del panel (pestañas y subtítulo)
export interface OrderInboxSummary
{
    pending:     number;
    confirmed:   number;
    cancelled:   number;
    total:       number;
    recentDays:  number;
    recentCount: number;
}
