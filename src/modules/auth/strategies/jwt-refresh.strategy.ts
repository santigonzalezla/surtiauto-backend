import {Injectable} from '@nestjs/common';
import {PassportStrategy} from '@nestjs/passport';
import type {Request} from 'express';
import passportJwt from 'passport-jwt';
import * as argon2 from 'argon2';
import {environmentVariables} from '../../../config/index.js';
import type {RefreshSession, RefreshTokenPayload} from '../../../interfaces/LoggedUser.js';
import {readRefreshToken} from '../auth-cookie.util.js';
import {PrismaService} from '../../prisma/prisma.service.js';
import {BusinessException} from '../../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../../common/exceptions/error-codes.js';

const {Strategy} = passportJwt;

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh')
{
    constructor(private readonly prisma: PrismaService)
    {
        super({
            jwtFromRequest:    readRefreshToken,
            ignoreExpiration:  false,
            secretOrKey:       environmentVariables.jwtRefreshSecret,
            passReqToCallback: true,
        });
    }

    // El token trae su id (jti): se busca una sola fila y se verifica un solo hash
    async validate(request: Request, payload: RefreshTokenPayload): Promise<RefreshSession>
    {
        const refreshToken = readRefreshToken(request);
        if (!refreshToken) throw new BusinessException(ErrorCode.AUTH_002);

        const storedToken = await this.prisma.refreshToken.findFirst({
            where: {id: payload.jti, userId: payload.sub, revokedAt: null, expiresAt: {gt: new Date()}},
        });

        const isValidToken = storedToken !== null && (await argon2.verify(storedToken.tokenHash, refreshToken));
        if (!isValidToken) throw new BusinessException(ErrorCode.AUTH_002);

        return {userId: payload.sub, email: payload.email, role: payload.role, refreshTokenId: payload.jti};
    }
}
