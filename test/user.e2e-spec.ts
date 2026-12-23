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

    describe('invitaciones (MAIL_DRIVER=log en pruebas: el enlace vuelve al panel)', () =>
    {
        const tokenFrom = (inviteUrl: string) => new URL(inviteUrl).searchParams.get('token') ?? '';
        const invite    = async () =>
        {
            const email    = `invitado-${uniqueSuffix()}@surtiauto.test`;
            const response = await asAdmin('post', '/api/user').send({email, firstName: 'Luis', lastName: 'Mora', role: 'EDITOR'});
            return {email, response, token: tokenFrom(response.body.invitation?.inviteUrl ?? 'http://x')};
        };

        it('crear sin contraseña invita: queda pendiente y devuelve el enlace porque el correo no salió', async () =>
        {
            const {response, token} = await invite();

            expect(response.status).toBe(201);
            expect(response.body.invitationStatus).toBe('pending');
            expect(response.body.invitation).toMatchObject({isEmailSent: false});
            expect(response.body.invitation.inviteUrl).toContain('/admin/activar?token=');
            expect(await testApp.prisma.userInvitation.count({where: {tokenHash: token}})).toBe(0);   // solo se guarda el hash
        });

        it('el enlace muestra a quién es, fija la contraseña una sola vez y la persona entra', async () =>
        {
            const {email, token} = await invite();
            // El header va después de elegir el método: supertest no tiene .set() antes de .post()
            const postPublic = (path: string) => testApp.api().post(path).set('X-Forwarded-For', nextClientIp());

            expect((await postPublic('/api/auth/invitation/check').send({token})).body).toEqual({email: email.toLowerCase(), firstName: 'Luis'});   // el DTO guarda el correo en minúsculas
            expect((await postPublic('/api/auth/invitation/accept').send({token, password: 'clave-propia-2026'})).status).toBe(200);
            expect((await login(email, 'clave-propia-2026')).status).toBe(200);
            expectApiError(await postPublic('/api/auth/invitation/accept').send({token, password: 'otra-clave-2026'}), 410, 'INVITE_001');
        });

        it('reenviar invalida el enlace anterior; quien ya ingresó responde USER_003', async () =>
        {
            const {email, response, token} = await invite();
            const resent = await asAdmin('post', `/api/user/${response.body.id}/invitation`);

            expect(resent.status).toBe(200);
            expectApiError(await testApp.api().post('/api/auth/invitation/check').set('X-Forwarded-For', nextClientIp()).send({token}), 410, 'INVITE_001');

            await testApp.api().post('/api/auth/invitation/accept').set('X-Forwarded-For', nextClientIp()).send({token: tokenFrom(resent.body.inviteUrl), password: 'clave-propia-2026'});
            await login(email, 'clave-propia-2026');
            expectApiError(await asAdmin('post', `/api/user/${response.body.id}/invitation`), 409, 'USER_003');
        });

        it('un enlace vencido o inventado responde INVITE_001, y uno mal formado VAL_001', async () =>
        {
            const {response, token} = await invite();
            await testApp.prisma.userInvitation.updateMany({where: {userId: response.body.id}, data: {expiresAt: new Date(Date.now() - 1000)}});
            const check = (value: string) => testApp.api().post('/api/auth/invitation/check').set('X-Forwarded-For', nextClientIp()).send({token: value});

            expectApiError(await check(token), 410, 'INVITE_001');
            expect((await asAdmin('get', '/api/user')).body.find((user: {id: string}) => user.id === response.body.id).invitationStatus).toBe('expired');
            expectApiError(await check('A'.repeat(43)), 410, 'INVITE_001');
            expectApiError(await check('corto'), 400, 'VAL_001');
        });
    });

    it('registra las acciones en la auditoría', async () =>
    {
        expect(await testApp.prisma.auditLog.count({where: {userId: adminUserId, entityName: 'User'}})).toBeGreaterThan(0);
    });
});
