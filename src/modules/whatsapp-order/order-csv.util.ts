// Exportación de pedidos a CSV para Excel en español: separador ";" y BOM para que respete las tildes.

export interface OrderCsvRow
{
    numId:        number;
    createdAt:    Date;
    status:       string;
    customerName: string | null;
    customerNote: string | null;
    itemCount:    number;
    total:        number;
    items:        {productName: string; sku: string; quantity: number; unitPrice: number}[];
}

const STATUS_LABELS: Record<string, string> = {SENT: 'Pendiente', CONFIRMED: 'Atendido', CANCELLED: 'Cancelado'};

const dateTimeFormatter = new Intl.DateTimeFormat('es-CO', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Bogota',
});

// Comillas siempre; una celda que empieza con = + - @ se neutraliza para que Excel no la ejecute como fórmula
export const escapeCsvCell = (rawValue: string | number): string =>
{
    const text     = String(rawValue);
    const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
};

export const formatOrderDate = (date: Date): string => dateTimeFormatter.format(date).replace(',', '');

export const buildOrdersCsv = (orders: OrderCsvRow[]): string =>
{
    const header = ['Pedido', 'Fecha', 'Estado', 'Cliente', 'Nota', 'Unidades', 'Productos', 'Total (COP)'];
    const rows   = orders.map(order => [
        `SA-${order.numId}`,
        formatOrderDate(order.createdAt),
        STATUS_LABELS[order.status] ?? order.status,
        order.customerName ?? '',
        order.customerNote ?? '',
        order.itemCount,
        order.items.map(orderItem => `${orderItem.quantity} × ${orderItem.productName} (${orderItem.sku}) a ${orderItem.unitPrice}`).join(' | '),
        order.total,
    ]);

    return '﻿' + [header, ...rows].map(cells => cells.map(escapeCsvCell).join(';')).join('\r\n');
};
