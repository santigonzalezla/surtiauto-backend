import {createTestApp, type TestApp} from './support/test-app.js';

describe('health', () =>
{
    let testApp: TestApp;

    beforeAll(async () => { testApp = await createTestApp(); });
    afterAll(async () => { await testApp.close(); });

    it('live responde 200 con el estado de la memoria y el commit desplegado', async () =>
    {
        const response = await testApp.api().get('/api/health/live');
        expect(response.status).toBe(200);
        expect(response.body.status).toBe('ok');
        expect(response.body.release).toBe('local');
    });

    it('ready responde 200 cuando la base de datos contesta', async () =>
    {
        const response = await testApp.api().get('/api/health/ready');
        expect(response.status).toBe(200);
        expect(response.body.info.database.status).toBe('up');
    });
});
