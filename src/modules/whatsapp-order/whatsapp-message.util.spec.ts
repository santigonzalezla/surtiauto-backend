import {buildOrderMessage, buildWhatsAppUrl, formatCop} from './whatsapp-message.util.js';
import {DEFAULT_ORDER_TEMPLATE} from '../setting/setting-defaults.js';

const filterLine = {productName: 'Filtro', sku: 'FIL-1', quantity: 6, unitPrice: 10_500, lineTotal: 63_000};

describe('whatsapp-message.util', () =>
{
    it('formatea pesos colombianos sin decimales', () =>
    {
        expect(formatCop(1_250_000)).toMatch(/1\.250\.000/);
    });

    it('llena la plantilla por defecto con líneas, total, número de pedido y nota', () =>
    {
        const message = buildOrderMessage(DEFAULT_ORDER_TEMPLATE, {orderNumber: 42, orderLines: [filterLine], total: 63_000, customerNote: 'Envío a Bogotá'});
        expect(message).toContain('#SA-42');
        expect(message).toContain('6 x Filtro (FIL-1)');
        expect(message).toContain('Nota: Envío a Bogotá');
    });

    it('sin nota quita la línea de la nota y no deja renglones vacíos al final', () =>
    {
        const message = buildOrderMessage(DEFAULT_ORDER_TEMPLATE, {orderNumber: 42, orderLines: [filterLine], total: 63_000, customerNote: null});
        expect(message).not.toContain('Nota');
        expect(message).not.toContain('{nota}');
        expect(message.endsWith(formatCop(63_000))).toBe(true);
        expect(message).not.toMatch(/\n{3,}/);
    });

    it('respeta la plantilla del admin', () =>
    {
        const message = buildOrderMessage('Pedido {pedido}\n{items}\nTotal estimado: {total}', {orderNumber: 7, orderLines: [filterLine, {...filterLine, sku: 'FIL-2'}], total: 126_000});
        expect(message.split('\n')).toHaveLength(4);
        expect(message.startsWith('Pedido SA-7\n• 6 x Filtro (FIL-1)')).toBe(true);
    });

    it('codifica el texto en la URL', () =>
    {
        expect(buildWhatsAppUrl('573001234567', 'Hola & chao')).toBe('https://wa.me/573001234567?text=Hola%20%26%20chao');
    });
});
