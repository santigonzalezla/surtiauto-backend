import {CanActivate, ExecutionContext, Injectable} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
import {UserRole} from '../../../../generated/prisma/client.js';
import {ROLES_KEY} from '../decorators/roles.decorator.js';
import type {LoggedUser} from '../../../interfaces/LoggedUser.js';
import {BusinessException} from '../../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../../common/exceptions/error-codes.js';

// Índice mayor = más permisos. Un ADMIN pasa cualquier @Roles(EDITOR).
const ROLE_HIERARCHY: UserRole[] = [UserRole.EDITOR, UserRole.ADMIN];

@Injectable()
export class RolesGuard implements CanActivate
{
    constructor(private readonly reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean
    {
        const requiredRoles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);

        if (!requiredRoles || requiredRoles.length === 0) return true;

        const user = context.switchToHttp().getRequest<{user?: LoggedUser}>().user;
        if (!user) throw new BusinessException(ErrorCode.AUTH_002);

        const userLevel     = ROLE_HIERARCHY.indexOf(user.role);
        const requiredLevel = Math.min(...requiredRoles.map(role => ROLE_HIERARCHY.indexOf(role)));

        if (userLevel < requiredLevel) throw new BusinessException(ErrorCode.AUTH_003);
        return true;
    }
}
