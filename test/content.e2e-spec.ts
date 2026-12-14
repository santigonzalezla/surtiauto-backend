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
