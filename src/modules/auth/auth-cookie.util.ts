import type {CookieOptions, Request, Response} from 'express';
import {environmentVariables} from '../../config/index.js';

// El refresh token viaja solo en esta cookie httpOnly: JavaScript no puede leerla,
// así un XSS no puede robar la sesión. Se limita a /api/auth para no enviarla en
// cada petición a la API.
export const REFRESH_COOKIE = 'sa_rt';

const baseOptions = (): CookieOptions => ({
    httpOnly: true,
    secure:   environmentVariables.isProduction || environmentVariables.cookieSameSite === 'none',
    sameSite: environmentVariables.cookieSameSite,
    path:     '/api/auth',
    ...(environmentVariables.cookieDomain && {domain: environmentVariables.cookieDomain}),
});

export const setRefreshCookie = (res: Response, token: string, expiresAt: Date): void =>
{
    res.cookie(REFRESH_COOKIE, token, {...baseOptions(), expires: expiresAt});
};

export const clearRefreshCookie = (res: Response): void =>
{
    res.clearCookie(REFRESH_COOKIE, baseOptions());
};

// Solo se acepta desde la cookie httpOnly: nunca del body ni de la URL
export const readRefreshToken = (request: Request): string | null =>
    (request.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE] ?? null;
