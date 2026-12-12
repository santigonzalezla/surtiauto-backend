import {createTestApp, type TestApp} from './support/test-app.js';
import {ALLOWED_ORIGIN, expectApiError, nextClientIp} from './support/http.helper.js';
import {bearer, SEED_CREDENTIALS} from './support/auth.helper.js';
import {createPanelUser} from './support/user.fixture.js';

const extractRefreshCookie = (setCookieHeader: string[] | string | undefined): string =>
{
    const cookies       = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader ?? ''];
    const refreshCookie = cookies.find(cookie => cookie.startsWith('sa_rt='));
    if (!refreshCookie) throw new Error('La respuesta no trae la cookie sa_rt');
    return refreshCookie.split(';')[0];
};

describe('auth', () =>
{
    let testApp: TestApp;

    beforeAll(async () => { testApp = await createTestApp(); });
    afterAll(async () => { await testApp.close(); });

    const login = (credentials: {email: string; password: string}, clientIp = nextClientIp()) =>
        testApp.api().post('/api/auth/login').set('X-Forwarded-For', clientIp).send(credentials);

    describe('login', () =>
    {
        it('entrega el access token en el body y el refresh solo en una cookie httpOnly limitada a /api/auth', async () =>
        {
            const response = await login(SEED_CREDENTIALS.admin);

            expect(response.status).toBe(200);
            expect(response.body).toEqual({accessToken: expect.any(String)});

            const refreshCookie = ([] as string[]).concat(response.headers['set-cookie'] ?? []).find(cookie => cookie.startsWith('sa_rt='));
            expect(refreshCookie).toMatch(/HttpOnly/i);
            expect(refreshCookie).toMatch(/Path=\/api\/auth/);
            expect(refreshCookie).toMatch(/SameSite=Lax/i);
        });

        it('responde el mismo AUTH_001 con clave incorrecta o correo inexistente (no revela qué correos existen)', async () =>
        {
            const wrongPassword = await login({email: SEED_CREDENTIALS.editor.email, password: 'clave-equivocada-1'});
            const unknownEmail  = await login({email: 'nadie@surtiauto.test', password: 'clave-equivocada-1'});

            expectApiError(wrongPassword, 401, 'AUTH_001');
            expectApiError(unknownEmail, 401, 'AUTH_001');
            expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
        });

        it('rechaza un usuario desactivado', async () =>
        {
            const inactiveUser = await createPanelUser(testApp, {isActive: false});
            expectApiError(await login({email: inactiveUser.email, password: inactiveUser.password}), 401, 'AUTH_001');
        });

        it('valida el body con VAL_001 y errores por campo', async () =>
        {
            const response = await login({email: 'no-es-correo'} as never);

            expectApiError(response, 400, 'VAL_001');
            expect(response.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({field: 'password'})]));
        });

        it('bloquea la cuenta 15 minutos tras 5 intentos fallidos, aunque luego llegue la clave correcta', async () =>
        {
            const user = await createPanelUser(testApp);

            for (let attempt = 1; attempt <= 5; attempt++)
                expectApiError(await login({email: user.email, password: 'clave-equivocada-1'}), 401, 'AUTH_001');

            const lockedResponse = await login({email: user.email, password: user.password});
            expectApiError(lockedResponse, 429, 'AUTH_004');
            expect(lockedResponse.body.message).toContain('15');
        });

        it('limita el login a 6 intentos por minuto por IP (RATE_001)', async () =>
        {
            const sameClientIp = nextClientIp();
            const statuses: number[] = [];
            for (let attempt = 1; attempt <= 7; attempt++)
                statuses.push((await login({email: 'nadie@surtiauto.test', password: 'clave-equivocada-1'}, sameClientIp)).status);

            expect(statuses.slice(0, 6)).toEqual([401, 401, 401, 401, 401, 401]);
            expectApiError(await login({email: 'nadie@surtiauto.test', password: 'x'.repeat(12)}, sameClientIp), 429, 'RATE_001');
        });
    });

    describe('sesión', () =>
    {
        it('me devuelve el perfil sin datos sensibles', async () =>
        {
            const {body: {accessToken}} = await login(SEED_CREDENTIALS.editor);
            const response              = await testApp.api().get('/api/auth/me').set('Authorization', bearer(accessToken));

            expect(response.status).toBe(200);
            expect(response.body).toMatchObject({email: SEED_CREDENTIALS.editor.email, role: 'EDITOR'});
            expect(response.body).not.toHaveProperty('passwordHash');
        });

        it('me sin token o con token alterado responde AUTH_002', async () =>
        {
            expectApiError(await testApp.api().get('/api/auth/me'), 401, 'AUTH_002');
            expectApiError(await testApp.api().get('/api/auth/me').set('Authorization', 'Bearer token.falso.123'), 401, 'AUTH_002');
        });
    });

    describe('refresh y logout (CSRF)', () =>
    {
        it('exige un Origin permitido: sin Origin o con uno ajeno responde AUTH_003', async () =>
        {
            const refreshCookie = extractRefreshCookie((await login(SEED_CREDENTIALS.editor)).headers['set-cookie']);

            expectApiError(await testApp.api().post('/api/auth/refresh').set('Cookie', refreshCookie), 403, 'AUTH_003');
            expectApiError(await testApp.api().post('/api/auth/refresh').set('Cookie', refreshCookie).set('Origin', 'https://sitio-malicioso.com'), 403, 'AUTH_003');
        });

        it('rota el refresh token: el nuevo funciona y el usado queda revocado', async () =>
        {
            const firstCookie = extractRefreshCookie((await login(SEED_CREDENTIALS.editor)).headers['set-cookie']);

            const refreshed = await testApp.api().post('/api/auth/refresh').set('Cookie', firstCookie).set('Origin', ALLOWED_ORIGIN);
            expect(refreshed.status).toBe(200);
            expect(refreshed.body).toEqual({accessToken: expect.any(String)});
            const secondCookie = extractRefreshCookie(refreshed.headers['set-cookie']);
            expect(secondCookie).not.toBe(firstCookie);

            expectApiError(await testApp.api().post('/api/auth/refresh').set('Cookie', firstCookie).set('Origin', ALLOWED_ORIGIN), 401, 'AUTH_002');
            expect((await testApp.api().post('/api/auth/refresh').set('Cookie', secondCookie).set('Origin', ALLOWED_ORIGIN)).status).toBe(200);
        });

        it('el refresh no acepta el token por body ni sin cookie', async () =>
        {
            expectApiError(await testApp.api().post('/api/auth/refresh').set('Origin', ALLOWED_ORIGIN).send({refreshToken: 'cualquier-cosa'}), 401, 'AUTH_002');
        });

        it('logout revoca la sesión y borra la cookie', async () =>
        {
            const refreshCookie = extractRefreshCookie((await login(SEED_CREDENTIALS.editor)).headers['set-cookie']);

            const loggedOut = await testApp.api().post('/api/auth/logout').set('Cookie', refreshCookie).set('Origin', ALLOWED_ORIGIN);
            expect(loggedOut.status).toBe(200);
            expect(([] as string[]).concat(loggedOut.headers['set-cookie'] ?? []).join(';')).toMatch(/sa_rt=;/);

            expectApiError(await testApp.api().post('/api/auth/refresh').set('Cookie', refreshCookie).set('Origin', ALLOWED_ORIGIN), 401, 'AUTH_002');
        });
    });
});
