import {CanActivate, ExecutionContext, Injectable} from '@nestjs/common';
import type {Request} from 'express';
import {isAllowedOrigin} from './allowed-origins.js';
import {BusinessException} from '../exceptions/business.exception.js';
import {ErrorCode} from '../exceptions/error-codes.js';

// Protección CSRF de las rutas que usan la cookie de refresh (auth/refresh y auth/logout):
// el navegador siempre envía Origin o Referer en un POST cross-site, y no se pueden falsificar.
@Injectable()
export class OriginGuard implements CanActivate
{
    canActivate(context: ExecutionContext): boolean
    {
        const request       = context.switchToHttp().getRequest<Request>();
        const requestOrigin = request.headers.origin ?? this.originFromReferer(request.headers.referer);

        if (!requestOrigin || !isAllowedOrigin(requestOrigin)) throw new BusinessException(ErrorCode.AUTH_003);
        return true;
    }

    private originFromReferer(referer: string | undefined): string | null
    {
        if (!referer) return null;
        try { return new URL(referer).origin; }
        catch { return null; }
    }
}
