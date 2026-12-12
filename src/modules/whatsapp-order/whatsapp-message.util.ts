// ─── MENSAJE DE WHATSAPP ───────────────────────────────────────────────────────
// Lo arma el backend con los precios que él mismo calculó: el cliente no puede alterar el total.

export interface OrderMessageLine
{
    productName: string;
    sku:         string;
    quantity:    number;
    unitPrice:   number;
    lineTotal:   number;
}

const copFormatter = new Intl.NumberFormat('es-CO', {style: 'currency', currency: 'COP', maximumFractionDigits: 0});

export const formatCop = (amount: number): string => copFormatter.format(amount).replace(/ /g, ' ');

export const buildOrderMessage = (orderNumber: number, orderLines: OrderMessageLine[], total: number, customerNote?: string | null): string =>
{
    const lineTexts = orderLines.map(orderLine =>
        `• ${orderLine.quantity} x ${orderLine.productName} (${orderLine.sku}) · ${formatCop(orderLine.unitPrice)} c/u = ${formatCop(orderLine.lineTotal)}`);

    return [
        `Hola, quiero hacer este pedido (#${orderNumber}):`,
        '',
        ...lineTexts,
        '',
        `Total: ${formatCop(total)}`,
        ...(customerNote ? ['', `Nota: ${customerNote}`] : []),
    ].join('\n');
};

export const buildWhatsAppUrl = (whatsappNumber: string, message: string): string =>
    `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
