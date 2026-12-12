import {createTestApp, type TestApp} from './support/test-app.js';
import {ALLOWED_ORIGIN, expectApiError, nextClientIp} from './support/http.helper.js';
import {bearer, loginAs} from './support/auth.helper.js';

describe('seguridad', () =>
{
    let testApp: TestApp;

    beforeAll(async () => { testApp = await createTestApp(); });
    afterAll(async () => { await testApp.close(); });

    describe('headers (helmet)', () =>
    {
        it('la API no puede cargar recursos ni ser embebida, y no revela el framework', async () =>
        {
            const response = await testApp.api().get('/api/category');

            expect(response.headers['content-security-policy']).toContain("default-src 'none'");
            expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
            expect(response.headers['x-content-type-options']).toBe('nosniff');
            expect(response.headers['strict-transport-security']).toContain('max-age=31536000');
            expect(response.headers['referrer-policy']).toBe('no-referrer');
            expect(response.headers).not.toHaveProperty('x-powered-by');
        });

        it('la documentación tiene su propia CSP: permite Scalar (script inline y jsDelivr) solo en /api/docs', async () =>
        {
            const docsResponse = await testApp.api().get('/api/docs');

            expect(docsResponse.status).toBe(200);
            expect(docsResponse.headers['content-security-policy']).toContain('https://cdn.jsdelivr.net');
            expect(docsResponse.headers['content-security-policy']).toContain("frame-ancestors 'none'");
        });

        it('publica el documento OpenAPI con las rutas de la API', async () =>
        {
            const response = await testApp.api().get('/api/openapi.json');

            expect(response.status).toBe(200);
            expect(Object.keys(response.body.paths)).toEqual(expect.arrayContaining(['/api/product', '/api/whatsapp-order']));
        });
    });

    describe('CORS', () =>
    {
        it('responde los headers CORS con credenciales a un origen permitido', async () =>
        {
            const response = await testApp.api().get('/api/category').set('Origin', ALLOWED_ORIGIN);

            expect(response.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
            expect(response.headers['access-control-allow-credentials']).toBe('true');
        });

        it('a un origen ajeno no le envía headers CORS (el navegador bloquea la lectura)', async () =>
        {
            const response = await testApp.api().get('/api/category').set('Origin', 'https://sitio-malicioso.com');

            expect(response.status).toBe(200);
            expect(response.headers).not.toHaveProperty('access-control-allow-origin');
        });

        it('el preflight solo permite los métodos y headers declarados', async () =>
        {
            const response = await testApp.api().options('/api/whatsapp-order').set('Origin', ALLOWED_ORIGIN).set('Access-Control-Request-Method', 'POST');

            expect(response.headers['access-control-allow-methods']).toBe('GET,POST,PATCH,DELETE');
            expect(response.headers['access-control-allow-headers']).toBe('Content-Type,Authorization');
        });
    });

    describe('entradas', () =>
    {
        const validConsent = () => ({anonymousId: crypto.randomUUID(), categories: ['necessary'], revision: 1});

        it('rechaza campos que el DTO no declara (VAL_001 con el campo señalado)', async () =>
        {
            const response = await testApp.api().post('/api/consent').set('X-Forwarded-For', nextClientIp()).send({...validConsent(), isAdmin: true});

            expectApiError(response, 400, 'VAL_001');
            expect(response.body.errors).toEqual([expect.objectContaining({field: 'isAdmin'})]);
        });

        it('responde VAL_001 a un JSON mal formado, sin filtrar el error del parser', async () =>
        {
            const response = await testApp.api().post('/api/consent').set('Content-Type', 'application/json').send('{"anonymousId": ');
            expectApiError(response, 400, 'VAL_001');
        });

        it('corta los bodies de más de 100 kb (413)', async () =>
        {
            const response = await testApp.api().post('/api/consent').send({...validConsent(), padding: 'x'.repeat(120_000)});
            expect(response.status).toBe(413);
            expect(response.body.code).toBe('FILE_001');
        });

        it('un parámetro repetido no rompe la API (hpp)', async () =>
        {
            const response = await testApp.api().get('/api/product?sort=newest&sort=price_asc');
            expect(response.status).toBeLessThan(500);
        });

        it('una ruta inexistente responde 404 con código, nunca el HTML de Express', async () =>
        {
            const response = await testApp.api().get('/api/no-existe');
            expectApiError(response, 404, 'DATA_001');
        });

        it('un id que no es UUID responde VAL_001, no un error de base de datos', async () =>
        {
            const editorToken = await loginAs(testApp, 'editor');
            const response    = await testApp.api().get('/api/admin/product/123').set('Authorization', bearer(editorToken));
            expectApiError(response, 400, 'VAL_001');
        });
    });
});
