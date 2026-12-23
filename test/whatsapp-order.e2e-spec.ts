import {createTestApp, type TestApp} from './support/test-app.js';
import {expectApiError, nextClientIp} from './support/http.helper.js';
import {bearer, loginAs} from './support/auth.helper.js';
import {createDraftProduct, createPublishedProduct, findCategoryId} from './support/catalog.fixture.js';

const MISSING_PRODUCT_ID = '00000000-0000-4000-8000-000000000000';

describe('pedido por WhatsApp', () =>
{
    let testApp: TestApp;
    let editorToken: string;
    let filtersCategoryId: string;
    let tieredProduct: {id: string};

    beforeAll(async () =>
    {
        testApp           = await createTestApp();
        editorToken       = await loginAs(testApp, 'editor');
        filtersCategoryId = await findCategoryId(testApp, 'filtros');
        // 1 a 5: 18.000 · desde 6: 16.200 · desde 12: 15.000
        tieredProduct     = await createPublishedProduct(testApp, editorToken, filtersCategoryId, {
            basePrice: 18_000, stock: 40, priceTiers: [{minQuantity: 6, unitPrice: 16_200}, {minQuantity: 12, unitPrice: 15_000}],
        });
    });
    afterAll(async () => { await testApp.close(); });

    const quote       = (items: {productId: string; quantity: number}[]) => testApp.api().post('/api/whatsapp-order/quote').send({items});
    const createOrder = (body: Record<string, unknown>) => testApp.api().post('/api/whatsapp-order').set('X-Forwarded-For', nextClientIp()).send(body);
    const asEditor    = (method: 'get' | 'patch', path: string) => testApp.api()[method](path).set('Authorization', bearer(editorToken));

    describe('cotización', () =>
    {
        it('aplica la escala sobre el total del producto aunque venga en varias líneas, y sugiere la siguiente', async () =>
        {
            const response = await quote([{productId: tieredProduct.id, quantity: 4}, {productId: tieredProduct.id, quantity: 2}]);

            expect(response.status).toBe(200);
            expect(response.body.lines).toHaveLength(1);
            expect(response.body.lines[0]).toMatchObject({quantity: 6, unitPrice: 16_200, lineTotal: 97_200, nextTier: {minQuantity: 12, unitPrice: 15_000}});
            expect(response.body).toMatchObject({total: 97_200, itemCount: 6});
        });

        it('una unidad paga el precio base', async () =>
        {
            const response = await quote([{productId: tieredProduct.id, quantity: 1}]);
            expect(response.body.lines[0].unitPrice).toBe(18_000);
        });

        it('cantidad menor a 1 responde CART_001', async () =>
        {
            expectApiError(await quote([{productId: tieredProduct.id, quantity: 0}]), 400, 'CART_001');
        });

        it('más unidades que el stock responde STOCK_001 diciendo cuántas quedan', async () =>
        {
            const response = await quote([{productId: tieredProduct.id, quantity: 500}]);

            expectApiError(response, 409, 'STOCK_001');
            expect(response.body.message).toContain('Quedan 40');
            expect(response.body.details).toMatchObject({available: 40, productId: tieredProduct.id});
        });

        it('un producto agotado responde STOCK_002', async () =>
        {
            const soldOut = await createPublishedProduct(testApp, editorToken, filtersCategoryId, {stock: 0});
            expectApiError(await quote([{productId: soldOut.id, quantity: 1}]), 409, 'STOCK_002');
        });

        it('un producto inexistente o en borrador responde PROD_001', async () =>
        {
            const draft = await createDraftProduct(testApp, editorToken, filtersCategoryId);

            expectApiError(await quote([{productId: MISSING_PRODUCT_ID, quantity: 1}]), 404, 'PROD_001');
            expectApiError(await quote([{productId: draft.id, quantity: 1}]), 404, 'PROD_001');
        });

        it('ignora cualquier precio que mande el cliente', async () =>
        {
            const response = await testApp.api().post('/api/whatsapp-order/quote').send({items: [{productId: tieredProduct.id, quantity: 1, unitPrice: 1}]});
            expectApiError(response, 400, 'VAL_001');
        });
    });

    describe('pedido', () =>
    {
        it('guarda el pedido, limpia la nota y devuelve el enlace de WhatsApp con el mensaje', async () =>
        {
            const response = await createOrder({
                items:        [{productId: tieredProduct.id, quantity: 2}],
                customerName: 'Laura <b>Gómez</b>',
                customerNote: 'Bogotá <script>alert(1)</script>placa ABC123',
            });

            expect(response.status).toBe(201);
            expect(response.body).toMatchObject({orderNumber: expect.any(Number), total: 36_000});

            const whatsappUrl = new URL(response.body.whatsappUrl);
            expect(whatsappUrl.origin + whatsappUrl.pathname).toBe('https://wa.me/573001112233');
            expect(whatsappUrl.searchParams.get('text')).toContain(`#SA-${response.body.orderNumber}`);
            expect(whatsappUrl.searchParams.get('text')).not.toContain('<script>');

            const savedOrder = await testApp.prisma.whatsAppOrder.findFirstOrThrow({where: {numId: response.body.orderNumber}});
            expect(savedOrder.customerName).toBe('Laura Gómez');
            expect(savedOrder.customerNote).not.toMatch(/[<>]/);
        });

        it('rechaza un client id de GA4 con formato inválido', async () =>
        {
            expectApiError(await createOrder({items: [{productId: tieredProduct.id, quantity: 1}], gaClientId: 'robado<script>'}), 400, 'VAL_001');
        });

        it('limita la creación a 5 pedidos por minuto por IP', async () =>
        {
            const sameClientIp = nextClientIp();
            const send         = () => testApp.api().post('/api/whatsapp-order').set('X-Forwarded-For', sameClientIp).send({items: [{productId: tieredProduct.id, quantity: 1}]});

            for (let attempt = 1; attempt <= 5; attempt++) expect((await send()).status).toBe(201);
            expectApiError(await send(), 429, 'RATE_001');
        });
    });

    describe('lo más pedido', () =>
    {
        it('incluye lo pedido por WhatsApp y nunca pasa de 24 productos', async () =>
        {
            await createOrder({items: [{productId: tieredProduct.id, quantity: 30}]});

            const response = await testApp.api().get('/api/product/top-ordered');

            expect(response.status).toBe(200);
            expect(response.body.length).toBeLessThanOrEqual(24);
            expect(response.body.map((productCard: {id: string}) => productCard.id)).toContain(tieredProduct.id);
        });
    });

    describe('panel', () =>
    {
        const createOrderFor = async (productId: string, quantity: number): Promise<string> =>
        {
            const response = await createOrder({items: [{productId, quantity}], gaClientId: '1234567890.1712345678'});
            const order    = await testApp.prisma.whatsAppOrder.findFirstOrThrow({where: {numId: response.body.orderNumber}, select: {id: true}});
            return order.id;
        };

        it('lista los pedidos sin exponer el client id de GA4', async () =>
        {
            await createOrderFor(tieredProduct.id, 1);
            const response = await asEditor('get', '/api/admin/whatsapp-order?status=SENT&limit=5');

            expect(response.status).toBe(200);
            expect(response.body.data.length).toBeGreaterThan(0);
            expect(response.body.data[0]).not.toHaveProperty('gaClientId');
        });

        it('confirmar descuenta el stock, deja auditoría y no se puede confirmar dos veces', async () =>
        {
            const product = await createPublishedProduct(testApp, editorToken, filtersCategoryId, {stock: 40});
            const orderId = await createOrderFor(product.id, 6);

            expect((await asEditor('patch', `/api/admin/whatsapp-order/${orderId}/confirm`)).status).toBe(200);
            expect((await testApp.prisma.product.findUniqueOrThrow({where: {id: product.id}})).stock).toBe(34);
            expect(await testApp.prisma.auditLog.count({where: {action: 'whatsapp-order.confirm', entityId: orderId}})).toBe(1);

            expectApiError(await asEditor('patch', `/api/admin/whatsapp-order/${orderId}/confirm`), 409, 'ORDER_002');
        });

        it('si el stock bajó después del pedido, no confirma y el pedido sigue pendiente', async () =>
        {
            const product = await createPublishedProduct(testApp, editorToken, filtersCategoryId, {stock: 10});
            const orderId = await createOrderFor(product.id, 8);
            await testApp.prisma.product.update({where: {id: product.id}, data: {stock: 3}});

            expectApiError(await asEditor('patch', `/api/admin/whatsapp-order/${orderId}/confirm`), 409, 'STOCK_001');
            expect((await testApp.prisma.whatsAppOrder.findUniqueOrThrow({where: {id: orderId}})).status).toBe('SENT');
            expect((await testApp.prisma.product.findUniqueOrThrow({where: {id: product.id}})).stock).toBe(3);
        });

        it('cancelar no toca el stock y un pedido cancelado no se puede confirmar', async () =>
        {
            const product = await createPublishedProduct(testApp, editorToken, filtersCategoryId, {stock: 10});
            const orderId = await createOrderFor(product.id, 2);

            expect((await asEditor('patch', `/api/admin/whatsapp-order/${orderId}/cancel`)).status).toBe(200);
            expect((await testApp.prisma.product.findUniqueOrThrow({where: {id: product.id}})).stock).toBe(10);
            expectApiError(await asEditor('patch', `/api/admin/whatsapp-order/${orderId}/confirm`), 409, 'ORDER_002');
        });

        it('cada línea guarda la escala aplicada y el precio base, para mostrar el ahorro', async () =>
        {
            await createOrderFor(tieredProduct.id, 7);
            const response  = await asEditor('get', '/api/admin/whatsapp-order?status=SENT&limit=1');
            const orderLine = response.body.data[0].items[0];

            expect(orderLine).toMatchObject({quantity: 7, unitPrice: 16_200, basePrice: 18_000, tierMinQuantity: 6, tierMaxQuantity: 11});
            expect(orderLine).toHaveProperty('imageUrl');
        });

        it('el detalle de un pedido trae sus líneas; uno inexistente responde ORDER_001', async () =>
        {
            const orderId  = await createOrderFor(tieredProduct.id, 2);
            const response = await asEditor('get', `/api/admin/whatsapp-order/${orderId}`);

            expect(response.status).toBe(200);
            expect(response.body).toMatchObject({id: orderId, status: 'SENT', itemCount: 2});
            expect(response.body).not.toHaveProperty('gaClientId');
            expectApiError(await asEditor('get', `/api/admin/whatsapp-order/${MISSING_PRODUCT_ID}`), 404, 'ORDER_001');
        });

        it('el resumen cuenta por estado y el CSV trae una fila por pedido', async () =>
        {
            const summary = await asEditor('get', '/api/admin/whatsapp-order/summary');
            expect(summary.status).toBe(200);
            expect(summary.body.total).toBe(summary.body.pending + summary.body.confirmed + summary.body.cancelled);
            expect(summary.body.pending).toBe(await testApp.prisma.whatsAppOrder.count({where: {status: 'SENT'}}));

            const exported = await asEditor('get', '/api/admin/whatsapp-order/export?status=SENT');
            expect(exported.status).toBe(200);
            expect(exported.body.fileName).toMatch(/^pedidos-surtiauto-\d{4}-\d{2}-\d{2}\.csv$/);
            expect(exported.body.content.split('\r\n')).toHaveLength(summary.body.pending + 1);
            expect(exported.body.rowCount).toBe(summary.body.pending);
        });

        it('un pedido inexistente responde ORDER_001', async () =>
        {
            expectApiError(await asEditor('patch', `/api/admin/whatsapp-order/${MISSING_PRODUCT_ID}/confirm`), 404, 'ORDER_001');
        });
    });
});
