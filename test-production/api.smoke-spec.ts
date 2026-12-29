// ─── SMOKE TEST DE PRODUCCIÓN ─────────────────────────────────────────────────
// Corre contra la API desplegada después de cada deploy (workflow smoke-production). Solo lee:
// nunca crea pedidos, consentimientos ni sesiones en la base real.

const API_BASE_URL   = process.env.SMOKE_API_BASE_URL || 'https://surtiauto-backend-production.up.railway.app/api';
const FRONT_ORIGIN   = process.env.SMOKE_FRONT_ORIGIN || 'https://surtiauto-frontend.vercel.app';
const FOREIGN_ORIGIN = 'https://evil.example';

const getJson = async (path: string) =>
{
    const response = await fetch(`${API_BASE_URL}${path}`);
    return {status: response.status, headers: response.headers, body: await response.json()};
};

const preflightFrom = (origin: string) => fetch(`${API_BASE_URL}/whatsapp-order`, {
    method:  'OPTIONS',
    headers: {'Origin': origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type'},
});

describe('salud', () =>
{
    it('ready confirma que la base de datos contesta', async () =>
    {
        const {status, body} = await getJson('/health/ready');
        expect(status).toBe(200);
        expect(body.details.database.status).toBe('up');
    });

    it('live dice qué commit está desplegado', async () =>
    {
        const {status, body} = await getJson('/health/live');
        expect(status).toBe(200);
        expect(body.release).toMatch(/^[0-9a-f]{7,40}$/);
    });
});

describe('catálogo público', () =>
{
    it.each(['/category', '/section', '/setting', '/product/featured'])('%s responde 200', async path =>
    {
        expect((await getJson(path)).status).toBe(200);
    });

    it('los productos traen precio y escalas (las migraciones están aplicadas)', async () =>
    {
        const {status, body} = await getJson('/product?limit=5');
        expect(status).toBe(200);
        expect(body.total).toBeGreaterThan(0);
        expect(body.data[0]).toEqual(expect.objectContaining({slug: expect.any(String), basePrice: expect.any(Number), priceTiers: expect.any(Array)}));
    });

    it('una ficha se lee por slug', async () =>
    {
        const {body: productPage} = await getJson('/product?limit=1');
        const {status, body}      = await getJson(`/product/${productPage.data[0].slug}`);
        expect(status).toBe(200);
        expect(body.slug).toBe(productPage.data[0].slug);
    });
});

describe('seguridad', () =>
{
    it('CORS acepta el front y rechaza otros orígenes', async () =>
    {
        expect((await preflightFrom(FRONT_ORIGIN)).headers.get('access-control-allow-origin')).toBe(FRONT_ORIGIN);
        expect((await preflightFrom(FOREIGN_ORIGIN)).headers.get('access-control-allow-origin')).toBeNull();
    });

    it('responde con helmet y sin delatar el framework', async () =>
    {
        const {headers} = await getJson('/category');
        expect(headers.get('strict-transport-security')).toContain('max-age=');
        expect(headers.get('x-content-type-options')).toBe('nosniff');
        expect(headers.get('x-powered-by')).toBeNull();
        expect(headers.get('x-ratelimit-limit')).not.toBeNull();
    });

    it('el panel exige sesión y la documentación exige credenciales', async () =>
    {
        const {status, body} = await getJson('/admin/whatsapp-order');
        expect(status).toBe(401);
        expect(body.code).toBe('AUTH_002');
        expect((await fetch(`${API_BASE_URL}/docs`)).status).toBe(401);
    });

    it('los errores salen con código del catálogo y sin stack', async () =>
    {
        const {status, body} = await getJson('/no-existe');
        expect(status).toBe(404);
        expect(body.code).toBe('DATA_001');
        expect(JSON.stringify(body)).not.toMatch(/stack|at \w+ \(/);
    });

    it('la validación rechaza datos inválidos antes de tocar la base', async () =>
    {
        const response = await fetch(`${API_BASE_URL}/consent`, {
            method:  'POST',
            headers: {'Content-Type': 'application/json'},
            body:    JSON.stringify({anonymousId: 'no-es-uuid', categories: ['cualquiera'], revision: 1}),
        });
        expect(response.status).toBe(400);
        expect((await response.json()).code).toBe('VAL_001');
    });
});
