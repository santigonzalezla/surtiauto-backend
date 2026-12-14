import {buildOrderMessage, buildWhatsAppUrl, formatCop} from './whatsapp-message.util.js';

describe('whatsapp-message.util', () =>
{
    it('formatea pesos colombianos sin decimales', () =>
    {
        expect(formatCop(1_250_000)).toMatch(/1\.250\.000/);
    });

    it('arma el mensaje con líneas, total y nota', () =>
    {
        const message = buildOrderMessage(42, [{productName: 'Filtro', sku: 'FIL-1', quantity: 6, unitPrice: 10_500, lineTotal: 63_000}], 63_000, 'Envío a Bogotá');
        expect(message).toContain('#SA-42');
        expect(message).toContain('6 x Filtro (FIL-1)');
        expect(message).toContain('Nota: Envío a Bogotá');
    });

    it('codifica el texto en la URL', () =>
    {
        expect(buildWhatsAppUrl('573001234567', 'Hola & chao')).toBe('https://wa.me/573001234567?text=Hola%20%26%20chao');
    });
});
