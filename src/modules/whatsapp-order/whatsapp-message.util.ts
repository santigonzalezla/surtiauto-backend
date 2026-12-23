import type {OrderMessageLine} from '../../interfaces/OrderQuote.js';
// ─── MENSAJE DE WHATSAPP ───────────────────────────────────────────────────────
// Lo arma el backend con los precios que él mismo calculó: el cliente no puede alterar el total.

const copFormatter = new Intl.NumberFormat('es-CO', {style: 'currency', currency: 'COP', maximumFractionDigits: 0});

export const formatCop = (amount: number): string => copFormatter.format(amount).replace(/ /g, ' ');

interface OrderMessageData
{
    orderNumber:   number;
    orderLines:    OrderMessageLine[];
    total:         number;
    customerNote?: string | null;
}

// Llena la plantilla que edita el admin ({items} {total} {pedido} {nota}). Sin nota, la línea que la lleva
// se quita entera ("Nota: {nota}" no queda colgando) y se compactan los renglones vacíos que sobren.
export const buildOrderMessage = (template: string, {orderNumber, orderLines, total, customerNote}: OrderMessageData): string =>
{
    const itemsText = orderLines
        .map(orderLine => `• ${orderLine.quantity} x ${orderLine.productName} (${orderLine.sku}) · ${formatCop(orderLine.unitPrice)} c/u = ${formatCop(orderLine.lineTotal)}`)
        .join('\n');

    const templateLines = customerNote ? template.split('\n') : template.split('\n').filter(templateLine => !templateLine.includes('{nota}'));

    return templateLines.join('\n')
        .replaceAll('{items}', itemsText)
        .replaceAll('{total}', formatCop(total))
        .replaceAll('{pedido}', `SA-${orderNumber}`)
        .replaceAll('{nota}', customerNote ?? '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
};

export const buildWhatsAppUrl = (whatsappNumber: string, message: string): string =>
    `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
