import {createTestApp, type TestApp} from './support/test-app.js';
import {expectApiError, nextClientIp} from './support/http.helper.js';
import {bearer, loginAs} from './support/auth.helper.js';
import {createPublishedProduct, findCategoryId} from './support/catalog.fixture.js';

describe('contenido del sitio', () =>
{
    let testApp: TestApp;
    let editorToken: string;
    let adminToken: string;

    beforeAll(async () =>
    {
        testApp     = await createTestApp();
        editorToken = await loginAs(testApp, 'editor');
        adminToken  = await loginAs(testApp, 'admin');
    });
    afterAll(async () => { await testApp.close(); });

    describe('configuración', () =>
    {
        it('el admin edita una clave, el HTML se limpia y la tienda la lee', async () =>
        {
            const response = await testApp.api().patch('/api/setting/announcementBar').set('Authorization', bearer(adminToken))
                .send({value: {text: 'Envíos gratis <img src=x onerror=alert(1)>en Bogotá', isActive: true}});

            expect(response.status).toBe(200);
            const publicSettings = await testApp.api().get('/api/setting');
            expect(publicSettings.body.announcementBar).toEqual({text: 'Envíos gratis en Bogotá', isActive: true});
        });

        it('una clave que no existe responde DATA_001', async () =>
        {
            const response = await testApp.api().patch('/api/setting/jwtSecret').set('Authorization', bearer(adminToken)).send({value: {text: 'x'}});
            expectApiError(response, 404, 'DATA_001');
        });

        describe('valor de cada clave', () =>
        {
            const saveSetting = (key: string, value: Record<string, unknown>) =>
                testApp.api().patch(`/api/setting/${key}`).set('Authorization', bearer(adminToken)).send({value});
            const fieldsWithError = (response: {body: {errors?: {field: string}[]}}) => (response.body.errors ?? []).map(fieldError => fieldError.field).sort();

            const validWhatsApp = {
                number:           '573001112233',
                schedule:         {days: [1, 2, 3, 4, 5], opensAt: '07:30', closesAt: '17:00'},
                orderTemplate:    'Pedido {pedido}\n{items}\nTotal estimado: {total}\nNota: {nota}',
                helpTemplate:     'Hola, busco la referencia de {producto}',
                afterHoursNotice: {isActive: true, text: 'Te respondemos mañana a las 7:30 a. m.'},
            };

            // Las demás suites usan la configuración por defecto
            afterAll(async () => { await testApp.prisma.setting.deleteMany({where: {key: {in: ['whatsapp', 'storeInfo', 'socialLinks']}}}); });

            it('sin guardar, la tienda recibe WhatsApp con los valores por defecto', async () =>
            {
                await testApp.prisma.setting.deleteMany({where: {key: 'whatsapp'}});
                const publicSettings = await testApp.api().get('/api/setting');

                expect(publicSettings.body.whatsapp).toMatchObject({number: '573001112233', schedule: {days: [1, 2, 3, 4, 5, 6]}, afterHoursNotice: {isActive: false}});
                expect(publicSettings.body.whatsapp.orderTemplate).toContain('{items}');
            });

            it('rechaza un número sin indicativo, una plantilla sin {items}, horas mal escritas y campos extra', async () =>
            {
                const response = await saveSetting('whatsapp', {
                    ...validWhatsApp,
                    number:        '3001112233',
                    orderTemplate: 'Hola, quiero hacer un pedido por {total}',
                    schedule:      {days: [1, 8], opensAt: '8am', closesAt: '17:00'},
                    apiKey:        'secreto',
                });

                expectApiError(response, 400, 'VAL_001');
                expect(fieldsWithError(response)).toEqual(['value.apiKey', 'value.number', 'value.orderTemplate', 'value.schedule.days', 'value.schedule.opensAt']);
            });

            it('el pedido usa el número y la plantilla guardados', async () =>
            {
                expect((await saveSetting('whatsapp', {...validWhatsApp, number: '573109998877'})).status).toBe(200);
                const product = await createPublishedProduct(testApp, editorToken, await findCategoryId(testApp, 'frenos'));

                const order       = await testApp.api().post('/api/whatsapp-order').set('X-Forwarded-For', nextClientIp()).send({items: [{productId: product.id, quantity: 1}]});
                const whatsappUrl = new URL(order.body.whatsappUrl);
                const message     = whatsappUrl.searchParams.get('text') ?? '';

                expect(whatsappUrl.pathname).toBe('/573109998877');
                expect(message.startsWith(`Pedido SA-${order.body.orderNumber}\n• 1 x `)).toBe(true);
                expect(message).toContain('Total estimado:');
                expect(message).not.toContain('Nota');   // sin nota, su línea se quita
            });

            it('valida los datos legales y las redes', async () =>
            {
                const storeInfo = await saveSetting('storeInfo', {name: 'Surtiauto', taxId: 'abc', email: 'no-es-correo'});
                expectApiError(storeInfo, 400, 'VAL_001');
                expect(fieldsWithError(storeInfo)).toEqual(['value.email', 'value.taxId']);

                const socialLinks = await saveSetting('socialLinks', {instagram: 'javascript:alert(1)', facebook: 'https://facebook.com/surtiauto'});
                expect(fieldsWithError(socialLinks)).toEqual(['value.instagram']);

                expect((await saveSetting('storeInfo', {name: 'Surtiauto', legalName: 'Palermo S.A.S.', taxId: '900.123.456-7', email: 'ventas@surtiauto.co'})).status).toBe(200);
            });
        });
    });

    describe('secciones del inicio', () =>
    {
        const asEditor = (method: 'get' | 'post' | 'patch' | 'delete', path: string) => testApp.api()[method](path).set('Authorization', bearer(editorToken));

        it('una sección activa con productos aparece en la tienda; una vencida no', async () =>
        {
            const product = await createPublishedProduct(testApp, editorToken, await findCategoryId(testApp, 'frenos'));
            const active  = await asEditor('post', '/api/admin/section').send({type: 'PRODUCT_RAIL', title: 'Más vendidos e2e', productIds: [product.id]});
            const expired = await asEditor('post', '/api/admin/section').send({
                type: 'FLASH_SALE', title: 'Oferta vencida e2e', startsAt: '2026-01-01T00:00:00.000Z', endsAt: '2026-01-02T00:00:00.000Z',
            });
            expect([active.status, expired.status]).toEqual([201, 201]);

            const publicTitles = (await testApp.api().get('/api/section')).body.map((section: {title: string}) => section.title);
            expect(publicTitles).toContain('Más vendidos e2e');
            expect(publicTitles).not.toContain('Oferta vencida e2e');
        });

        it('la fecha final debe ser posterior a la inicial', async () =>
        {
            const response = await asEditor('post', '/api/admin/section').send({
                type: 'FLASH_SALE', title: 'Fechas al revés', startsAt: '2026-12-31T00:00:00.000Z', endsAt: '2026-12-01T00:00:00.000Z',
            });
            expectApiError(response, 400, 'VAL_001');
            expect(response.body.errors).toEqual([expect.objectContaining({field: 'endsAt'})]);
        });

        it('una sección inexistente responde SECT_001', async () =>
        {
            expectApiError(await asEditor('delete', '/api/admin/section/00000000-0000-4000-8000-000000000000'), 404, 'SECT_001');
        });

        it('los bloques propios de la página existen y no se crean, borran ni cambian de tipo', async () =>
        {
            const sections = (await asEditor('get', '/api/admin/section')).body as {id: string; type: string}[];
            const catalog  = sections.find(section => section.type === 'CATALOG')!;
            expect(sections.map(section => section.type)).toEqual(expect.arrayContaining(['CATALOG', 'TOP_ORDERED', 'BULK_SHOWCASE', 'CATEGORIES']));

            expectApiError(await asEditor('post', '/api/admin/section').send({type: 'CATALOG', title: 'Otro catálogo'}), 400, 'SECT_002');
            expectApiError(await asEditor('delete', `/api/admin/section/${catalog.id}`), 400, 'SECT_002');
            expectApiError(await asEditor('patch', `/api/admin/section/${catalog.id}`).send({type: 'BANNER'}), 400, 'SECT_002');

            const hidden = await asEditor('patch', `/api/admin/section/${catalog.id}`).send({isActive: false});
            expect(hidden.body.isActive).toBe(true);
        });

        it('el orden se guarda completo y la tienda lo respeta', async () =>
        {
            const sections   = (await asEditor('get', '/api/admin/section')).body as {id: string}[];
            const reversed   = sections.map(section => section.id).reverse();
            const reordered  = await asEditor('patch', '/api/admin/section/order').send({sectionIds: reversed});

            expect(reordered.status).toBe(200);
            expect(reordered.body.map((section: {id: string}) => section.id)).toEqual(reversed);
            expectApiError(await asEditor('patch', '/api/admin/section/order').send({sectionIds: reversed.slice(1)}), 400, 'SECT_003');
        });

        it('una sección automática trae los productos de su regla y guarda listas y enlaces seguros', async () =>
        {
            const product  = await createPublishedProduct(testApp, editorToken, await findCategoryId(testApp, 'frenos'), {stock: 2});
            const preview  = await asEditor('get', '/api/admin/section/rule-preview?rule=low_stock&stockThreshold=3&limit=24');
            expect(preview.body.total).toBeGreaterThan(0);

            const response = await asEditor('post', '/api/admin/section').send({
                type: 'LAST_UNITS', title: 'Últimas automáticas e2e',
                settings: {source: 'auto', rule: 'low_stock', stockThreshold: 3, limit: 24, sizes: ['205/55 R16'], link: {label: 'Ver', href: 'javascript:alert(1)'}},
            });
            expect(response.status).toBe(201);
            const lastSortOrder = Math.max(...(await asEditor('get', '/api/admin/section')).body.map((section: {sortOrder: number}) => section.sortOrder));
            expect(response.body.sortOrder).toBe(lastSortOrder);
            expect(response.body.settings.sizes).toEqual(['205/55 R16']);
            expect(response.body.settings.link).toBeUndefined();

            const publicSection = (await testApp.api().get('/api/section')).body.find((section: {title: string}) => section.title === 'Últimas automáticas e2e');
            expect(publicSection.products.map((productCard: {id: string}) => productCard.id)).toContain(product.id);
        });
    });

    describe('consentimiento de cookies', () =>
    {
        it('guarda la prueba del consentimiento con la IP truncada (Ley 1581)', async () =>
        {
            const anonymousId = crypto.randomUUID();
            const response    = await testApp.api().post('/api/consent').set('X-Forwarded-For', '181.52.33.77').send({anonymousId, categories: ['necessary', 'analytics'], revision: 1});

            expect(response.status).toBe(201);
            const record = await testApp.prisma.consentRecord.findFirstOrThrow({where: {anonymousId}});
            expect(record.ipPrefix).toBe('181.52.33.0');
            expect(record.categories).toEqual(['necessary', 'analytics']);
        });

        it('toma la IP del cliente y no la del edge de Railway ("cliente, edge")', async () =>
        {
            const anonymousId = crypto.randomUUID();
            const response    = await testApp.api().post('/api/consent').set('X-Forwarded-For', '181.52.40.12, 152.233.47.65').send({anonymousId, categories: ['necessary'], revision: 1});

            expect(response.status).toBe(201);
            const record = await testApp.prisma.consentRecord.findFirstOrThrow({where: {anonymousId}});
            expect(record.ipPrefix).toBe('181.52.40.0');
        });

        it('rechaza categorías desconocidas', async () =>
        {
            const response = await testApp.api().post('/api/consent').set('X-Forwarded-For', nextClientIp()).send({anonymousId: crypto.randomUUID(), categories: ['vender-datos'], revision: 1});
            expectApiError(response, 400, 'VAL_001');
        });
    });

    describe('dashboard', () =>
    {
        it('resume productos, pedidos y búsquedas sin resultado', async () =>
        {
            const response = await testApp.api().get('/api/dashboard/summary').set('Authorization', bearer(editorToken));

            expect(response.status).toBe(200);
            expect(response.body).toMatchObject({
                products:           {published: expect.any(Number), outOfStock: expect.any(Number), lowStock: expect.any(Number)},
                orders:             {pending: expect.any(Number), confirmedLast30Days: expect.any(Number), revenueLast30Days: expect.any(Number)},
                topMissingSearches: expect.any(Array),
            });
        });

        it('la actividad trae un día por entrada del rango y compara con el periodo anterior', async () =>
        {
            const response = await testApp.api().get('/api/dashboard/activity?days=7').set('Authorization', bearer(editorToken));

            expect(response.status).toBe(200);
            expect(response.body.daily).toHaveLength(7);
            expect(response.body).toMatchObject({
                days:           7,
                orders:         {current: expect.any(Number), previous: expect.any(Number)},
                estimatedValue: {current: expect.any(Number), previous: expect.any(Number)},
                volumeShare:    {current: expect.any(Number), previous: expect.any(Number)},
                stock:          {outOfStock: expect.any(Number), published: expect.any(Number)},
                topProducts:    expect.any(Array),
                recentOrders:   expect.any(Array),
            });
        });

        it('rechaza rangos que no están en el selector', async () =>
        {
            const response = await testApp.api().get('/api/dashboard/activity?days=9').set('Authorization', bearer(editorToken));
            expectApiError(response, 400, 'VAL_001');
        });
    });
});
