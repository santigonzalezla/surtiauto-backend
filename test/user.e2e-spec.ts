import {createTestApp, type TestApp} from './support/test-app.js';
import {ALLOWED_ORIGIN, expectApiError, nextClientIp, uniqueSuffix} from './support/http.helper.js';
import {bearer, loginAs} from './support/auth.helper.js';
import {createPanelUser} from './support/user.fixture.js';

describe('usuarios del panel', () =>
{
    let testApp: TestApp;
    let adminToken: string;
    let adminUserId: string;

    beforeAll(async () =>
    {
        testApp     = await createTestApp();
        adminToken  = await loginAs(testApp, 'admin');
        adminUserId = (await testApp.api().get('/api/auth/me').set('Authorization', bearer(adminToken))).body.id;
    });
    afterAll(async () => { await testApp.close(); });

    const asAdmin = (method: 'get' | 'post' | 'patch' | 'delete', path: string) => testApp.api()[method](path).set('Authorization', bearer(adminToken));
    const login   = (email: string, password: string) => testApp.api().post('/api/auth/login').set('X-Forwarded-For', nextClientIp()).send({email, password});

    it('lista los usuarios sin el hash de la contraseña', async () =>
    {
        const response = await asAdmin('get', '/api/user');

        expect(response.status).toBe(200);
        expect(response.body.length).toBeGreaterThanOrEqual(2);
        expect(response.body[0]).not.toHaveProperty('passwordHash');
    });

    it('crea un usuario con el correo normalizado y ese usuario puede entrar', async () =>
    {
        const email    = `Nuevo.${uniqueSuffix()}@Surtiauto.TEST`;
        const response = await asAdmin('post', '/api/user').send({email, firstName: 'Ana', lastName: 'Ruiz', role: 'EDITOR', password: 'clave-segura-2026'});

        expect(response.status).toBe(201);
        expect(response.body.email).toBe(email.toLowerCase());
        expect((await login(email.toLowerCase(), 'clave-segura-2026')).status).toBe(200);
    });

    it('exige una contraseña de 12+ caracteres con letras y números, con mensaje en español', async () =>
    {
        const response = await asAdmin('post', '/api/user').send({email: `debil-${uniqueSuffix()}@surtiauto.test`, firstName: 'Ana', lastName: 'Ruiz', role: 'EDITOR', password: 'corta'});

        expectApiError(response, 400, 'VAL_001');
        expect(JSON.stringify(response.body.errors)).toContain('al menos 12 caracteres');
    });

    it('un correo repetido responde DATA_002', async () =>
    {
        const existing = await createPanelUser(testApp);
        const response = await asAdmin('post', '/api/user').send({email: existing.email, firstName: 'Ana', lastName: 'Ruiz', role: 'EDITOR', password: 'clave-segura-2026'});

        expectApiError(response, 409, 'DATA_002');
    });

    it('el admin no puede quitarse su propio rol ni borrarse (USER_002)', async () =>
    {
        expectApiError(await asAdmin('patch', `/api/user/${adminUserId}`).send({role: 'EDITOR'}), 400, 'USER_002');
        expectApiError(await asAdmin('delete', `/api/user/${adminUserId}`), 400, 'USER_002');
    });

    it('desactivar un usuario le cierra las sesiones abiertas', async () =>
    {
        const user          = await createPanelUser(testApp);
        const loginResponse = await login(user.email, user.password);
        const refreshCookie = ([] as string[]).concat(loginResponse.headers['set-cookie'] ?? []).find(cookie => cookie.startsWith('sa_rt='))!.split(';')[0];

        expect((await asAdmin('patch', `/api/user/${user.id}`).send({isActive: false})).status).toBe(200);

        expectApiError(await testApp.api().post('/api/auth/refresh').set('Cookie', refreshCookie).set('Origin', ALLOWED_ORIGIN), 401, 'AUTH_002');
        expectApiError(await login(user.email, user.password), 401, 'AUTH_001');
    });

    it('cambiar la contraseña invalida las sesiones y solo sirve la nueva', async () =>
    {
        const user = await createPanelUser(testApp);
        await login(user.email, user.password);

        expect((await asAdmin('patch', `/api/user/${user.id}`).send({password: 'clave-nueva-2026'})).status).toBe(200);
        expect(await testApp.prisma.refreshToken.count({where: {userId: user.id, revokedAt: null}})).toBe(0);
        expectApiError(await login(user.email, user.password), 401, 'AUTH_001');
        expect((await login(user.email, 'clave-nueva-2026')).status).toBe(200);
    });

    it('un usuario inexistente responde USER_001', async () =>
    {
        expectApiError(await asAdmin('patch', '/api/user/00000000-0000-4000-8000-000000000000').send({firstName: 'Nadie'}), 404, 'USER_001');
    });

    it('registra las acciones en la auditoría', async () =>
    {
        expect(await testApp.prisma.auditLog.count({where: {userId: adminUserId, entityName: 'User'}})).toBeGreaterThan(0);
    });
});
