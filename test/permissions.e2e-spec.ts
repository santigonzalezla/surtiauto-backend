import {createTestApp, type TestApp} from './support/test-app.js';
import {expectApiError} from './support/http.helper.js';
import {bearer, loginAs} from './support/auth.helper.js';

// Barrido de todas las rutas del panel: si alguien olvida @Roles o deja una ruta pública por error, falla aquí.
// Los ids son UUID válidos que no existen: los guards responden antes de buscar nada.
const ANY_ID = '00000000-0000-4000-8000-000000000000';

type HttpMethod = 'get' | 'post' | 'patch' | 'delete';

const EDITOR_ROUTES: [HttpMethod, string][] = [
    ['get',    '/api/auth/me'],
    ['get',    '/api/category/admin'],
    ['post',   '/api/category'],
    ['patch',  '/api/category/order'],
    ['patch',  `/api/category/${ANY_ID}`],
    ['get',    `/api/category/${ANY_ID}/attribute`],
    ['post',   `/api/category/${ANY_ID}/attribute`],
    ['patch',  `/api/category/${ANY_ID}/attribute/${ANY_ID}`],
    ['get',    '/api/admin/product'],
    ['get',    '/api/admin/product/summary'],
    ['get',    `/api/admin/product/${ANY_ID}`],
    ['post',   '/api/admin/product'],
    ['patch',  `/api/admin/product/${ANY_ID}`],
    ['post',   `/api/admin/product/${ANY_ID}/image`],
    ['patch',  `/api/admin/product/${ANY_ID}/image/order`],
    ['delete', `/api/admin/product/${ANY_ID}/image/${ANY_ID}`],
    ['get',    '/api/admin/section'],
    ['post',   '/api/admin/section'],
    ['patch',  `/api/admin/section/${ANY_ID}`],
    ['delete', `/api/admin/section/${ANY_ID}`],
    ['patch',  '/api/admin/section/order'],
    ['get',    '/api/admin/section/rule-preview'],
    ['get',    '/api/admin/whatsapp-order'],
    ['get',    '/api/admin/whatsapp-order/summary'],
    ['get',    '/api/admin/whatsapp-order/export'],
    ['get',    `/api/admin/whatsapp-order/${ANY_ID}`],
    ['patch',  `/api/admin/whatsapp-order/${ANY_ID}/confirm`],
    ['patch',  `/api/admin/whatsapp-order/${ANY_ID}/cancel`],
    ['get',    '/api/dashboard/summary'],
    ['get',    '/api/dashboard/activity'],
];

const ADMIN_ONLY_ROUTES: [HttpMethod, string][] = [
    ['get',    '/api/user'],
    ['post',   '/api/user'],
    ['patch',  `/api/user/${ANY_ID}`],
    ['delete', `/api/user/${ANY_ID}`],
    ['post',   `/api/user/${ANY_ID}/invitation`],
    ['delete', `/api/category/${ANY_ID}`],
    ['delete', `/api/category/${ANY_ID}/attribute/${ANY_ID}`],
    ['delete', `/api/admin/product/${ANY_ID}`],
    ['post',   `/api/admin/product/${ANY_ID}/restore`],
    ['patch',  '/api/setting/storeInfo'],
];

const describeRoute = ([method, path]: [HttpMethod, string]) => `${method.toUpperCase()} ${path}`;

describe('permisos del panel', () =>
{
    let testApp: TestApp;
    let editorToken: string;

    beforeAll(async () =>
    {
        testApp     = await createTestApp();
        editorToken = await loginAs(testApp, 'editor');
    });
    afterAll(async () => { await testApp.close(); });

    it.each([...EDITOR_ROUTES, ...ADMIN_ONLY_ROUTES].map(route => [describeRoute(route), route] as const))('%s sin sesión responde AUTH_002', async (_label, [method, path]) =>
    {
        expectApiError(await testApp.api()[method](path), 401, 'AUTH_002');
    });

    it.each(ADMIN_ONLY_ROUTES.map(route => [describeRoute(route), route] as const))('%s con rol editor responde AUTH_003', async (_label, [method, path]) =>
    {
        expectApiError(await testApp.api()[method](path).set('Authorization', bearer(editorToken)), 403, 'AUTH_003');
    });

    it.each(EDITOR_ROUTES.map(route => [describeRoute(route), route] as const))('%s con rol editor pasa los guards', async (_label, [method, path]) =>
    {
        const response = await testApp.api()[method](path).set('Authorization', bearer(editorToken));
        expect(response.status).not.toBe(401);
        expect(response.status).not.toBe(403);
    });
});
