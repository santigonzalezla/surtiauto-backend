import type {TestApp} from './test-app.js';
import {nextClientIp} from './http.helper.js';
import {TEST_ENVIRONMENT} from './test-environment.js';

export type SeedRole = 'admin' | 'editor';

export const SEED_CREDENTIALS: Record<SeedRole, {email: string; password: string}> = {
    admin:  {email: TEST_ENVIRONMENT.SEED_ADMIN_EMAIL, password: TEST_ENVIRONMENT.SEED_ADMIN_PASSWORD},
    editor: {email: TEST_ENVIRONMENT.SEED_EDITOR_EMAIL, password: TEST_ENVIRONMENT.SEED_EDITOR_PASSWORD},
};

export async function loginAs(testApp: TestApp, role: SeedRole): Promise<string>
{
    const response = await testApp.api()
        .post('/api/auth/login')
        .set('X-Forwarded-For', nextClientIp())
        .send(SEED_CREDENTIALS[role]);

    if (response.status !== 200) throw new Error(`Login de ${role} falló: ${response.status} ${JSON.stringify(response.body)}`);
    return response.body.accessToken as string;
}

export const bearer = (accessToken: string): string => `Bearer ${accessToken}`;
