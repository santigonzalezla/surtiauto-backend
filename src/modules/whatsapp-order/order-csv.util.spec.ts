import {buildOrdersCsv, escapeCsvCell} from './order-csv.util.js';

describe('exportación de pedidos', () =>
{
    it('escapa comillas y neutraliza fórmulas', () =>
    {
        expect(escapeCsvCell('Taller "El Rin"')).toBe('"Taller ""El Rin"""');
        expect(escapeCsvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    });

    it('arma una fila por pedido con fecha de Colombia y estado en español', () =>
    {
        const csv = buildOrdersCsv([{
            numId: 1042, createdAt: new Date('2026-12-13T15:30:00Z'), status: 'SENT', customerName: null, customerNote: 'Con factura',
            itemCount: 2, total: 598_000, items: [{productName: 'Llanta', sku: 'LLA-1', quantity: 2, unitPrice: 299_000}],
        }]);
        const [, firstRow] = csv.split('\r\n');
        expect(firstRow).toBe('"SA-1042";"13/12/2026 10:30";"Pendiente";"";"Con factura";"2";"2 × Llanta (LLA-1) a 299000";"598000"');
    });
});
