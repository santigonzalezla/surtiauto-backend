import * as argon2 from 'argon2';
import type {TestApp} from './test-app.js';
import {uniqueSuffix} from './http.helper.js';

// Usuario propio del test: así bloquearlo o desactivarlo no afecta a los demás archivos
export async function createPanelUser(testApp: TestApp, options: {role?: 'ADMIN' | 'EDITOR'; isActive?: boolean} = {}): Promise<{id: string; email: string; password: string}>
{
    const email    = `usuario-${uniqueSuffix().toLowerCase()}@surtiauto.test`;
    const password = 'clave-de-prueba-123';
    const user     = await testApp.prisma.user.create({
        data:   {email, passwordHash: await argon2.hash(password), firstName: 'Prueba', lastName: 'E2E', role: options.role ?? 'EDITOR', isActive: options.isActive ?? true},
        select: {id: true},
    });
    return {id: user.id, email, password};
}
