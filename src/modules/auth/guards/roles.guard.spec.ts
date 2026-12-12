import {ExecutionContext} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
import {UserRole} from '../../../../generated/prisma/client.js';
import {RolesGuard} from './roles.guard.js';
import {BusinessException} from '../../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../../common/exceptions/error-codes.js';

const contextForRole = (role?: UserRole) => ({
    getHandler:   () => undefined,
    getClass:     () => undefined,
    switchToHttp: () => ({getRequest: () => ({user: role ? {userId: 'user-1', email: 'admin@surtiauto.com.co', role} : undefined})}),
}) as unknown as ExecutionContext;

const expectErrorCode = (action: () => unknown, expectedCode: ErrorCode) =>
{
    try
    {
        action();
        expect.fail('se esperaba una BusinessException');
    }
    catch (thrownError)
    {
        expect(thrownError).toBeInstanceOf(BusinessException);
        expect((thrownError as BusinessException).errorDefinition.code).toBe(expectedCode);
    }
};

describe('RolesGuard', () =>
{
    const reflector = new Reflector();
    const guard     = new RolesGuard(reflector);

    it('deja pasar rutas sin @Roles', () =>
    {
        vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
        expect(guard.canActivate(contextForRole(UserRole.EDITOR))).toBe(true);
    });

    it('respeta la jerarquía: un ADMIN pasa una ruta de EDITOR', () =>
    {
        vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.EDITOR]);
        expect(guard.canActivate(contextForRole(UserRole.ADMIN))).toBe(true);
    });

    it('bloquea a un EDITOR en una ruta de ADMIN con AUTH_003', () =>
    {
        vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.ADMIN]);
        expectErrorCode(() => guard.canActivate(contextForRole(UserRole.EDITOR)), ErrorCode.AUTH_003);
    });

    it('sin usuario responde AUTH_002 (sesión expirada)', () =>
    {
        vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.EDITOR]);
        expectErrorCode(() => guard.canActivate(contextForRole()), ErrorCode.AUTH_002);
    });
});
