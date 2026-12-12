import {HttpException, Injectable, Logger} from '@nestjs/common';
import {JwtService} from '@nestjs/jwt';
import type {Request} from 'express';
import {randomUUID} from 'node:crypto';
import * as argon2 from 'argon2';
import {PrismaService} from '../prisma/prisma.service.js';
import {environmentVariables} from '../../config/index.js';
import {durationToMs} from '../../common/utils/duration.util.js';
import type {AccessTokenPayload, RefreshSession, RefreshTokenPayload} from '../../interfaces/LoggedUser.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {LoginDto} from './dto/login.dto.js';

export interface AuthTokens
{
    accessToken:      string;
    refreshToken:     string;
    refreshExpiresAt: Date;
}

export interface SessionUser
{
    id:        string;
    email:     string;
    firstName: string;
    lastName:  string;
    role:      AccessTokenPayload['role'];
}

// Tras MAX_FAILED_LOGINS intentos fallidos seguidos, la cuenta se bloquea LOCK_MINUTES minutos
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES      = 15;

@Injectable()
export class AuthService
{
    private readonly logger = new Logger(AuthService.name);

    constructor(
        private readonly prisma:     PrismaService,
        private readonly jwtService: JwtService,
    ) {}

    // ─── LOGIN ───────────────────────────────────────────────────────────────────

    async login(dto: LoginDto, request: Request): Promise<AuthTokens>
    {
        try
        {
            const user = await this.prisma.user.findFirst({where: {email: dto.email, deletedAt: null}});

            // Mismo código para correo inexistente y clave errada: no revela qué cuentas existen
            if (!user || !user.isActive) throw new BusinessException(ErrorCode.AUTH_001);

            if (user.lockedUntil && user.lockedUntil > new Date())
                throw new BusinessException(ErrorCode.AUTH_004, {minutes: this.minutesUntil(user.lockedUntil)});

            const isPasswordValid = await argon2.verify(user.passwordHash, dto.password);
            if (!isPasswordValid)
            {
                await this.registerFailedLogin(user.id, user.failedLoginCount);
                throw new BusinessException(ErrorCode.AUTH_001);
            }

            await this.prisma.user.update({
                where: {id: user.id},
                data:  {lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null},
            });

            const tokens = await this.generateTokens({sub: user.id, email: user.email, role: user.role}, request);
            this.logger.log(`login → success userId=${user.id}`);
            return tokens;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error('login → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── REFRESH (rotación) ──────────────────────────────────────────────────────

    async refreshTokens(session: RefreshSession, request: Request): Promise<AuthTokens>
    {
        try
        {
            // El token usado se revoca y se emite un par nuevo
            await this.prisma.refreshToken.update({where: {id: session.refreshTokenId}, data: {revokedAt: new Date()}});

            const tokens = await this.generateTokens({sub: session.userId, email: session.email, role: session.role}, request);
            this.logger.log(`refreshTokens → success userId=${session.userId}`);
            return tokens;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`refreshTokens → failed userId=${session.userId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── LOGOUT ──────────────────────────────────────────────────────────────────

    async logout(session: RefreshSession): Promise<{message: string}>
    {
        try
        {
            await this.prisma.refreshToken.update({where: {id: session.refreshTokenId}, data: {revokedAt: new Date()}});
            this.logger.log(`logout → success userId=${session.userId}`);
            return {message: 'Sesión cerrada correctamente.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`logout → failed userId=${session.userId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── PERFIL ──────────────────────────────────────────────────────────────────

    async getProfile(userId: string): Promise<SessionUser>
    {
        try
        {
            const user = await this.prisma.user.findFirst({
                where:  {id: userId, deletedAt: null, isActive: true},
                select: {id: true, email: true, firstName: true, lastName: true, role: true},
            });

            if (!user) throw new BusinessException(ErrorCode.AUTH_002);
            return user;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`getProfile → failed userId=${userId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── HELPERS ─────────────────────────────────────────────────────────────────

    private async registerFailedLogin(userId: string, previousFailedCount: number): Promise<void>
    {
        const failedLoginCount = previousFailedCount + 1;
        const shouldLock       = failedLoginCount >= MAX_FAILED_LOGINS;

        await this.prisma.user.update({
            where: {id: userId},
            data:  {
                failedLoginCount: shouldLock ? 0 : failedLoginCount,
                lockedUntil:      shouldLock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : undefined,
            },
        });

        if (shouldLock) this.logger.warn(`registerFailedLogin → cuenta bloqueada ${LOCK_MINUTES} min userId=${userId}`);
    }

    private minutesUntil(futureDate: Date): number
    {
        return Math.max(1, Math.ceil((futureDate.getTime() - Date.now()) / 60_000));
    }

    private async generateTokens(payload: AccessTokenPayload, request: Request): Promise<AuthTokens>
    {
        const refreshTokenId = randomUUID();
        const expiresAt      = new Date(Date.now() + durationToMs(environmentVariables.jwtRefreshTokenExpiration));

        const [accessToken, refreshToken] = await Promise.all([
            this.jwtService.signAsync(payload, {
                secret:    environmentVariables.jwtSecret,
                expiresIn: durationToMs(environmentVariables.jwtAccessTokenExpiration) / 1000,
            }),
            this.jwtService.signAsync({...payload, jti: refreshTokenId} satisfies RefreshTokenPayload, {
                secret:    environmentVariables.jwtRefreshSecret,
                expiresIn: durationToMs(environmentVariables.jwtRefreshTokenExpiration) / 1000,
            }),
        ]);

        // Solo se guarda el hash del refresh token, nunca el token en claro
        await this.prisma.refreshToken.create({
            data: {
                id:        refreshTokenId,
                userId:    payload.sub,
                tokenHash: await argon2.hash(refreshToken),
                expiresAt,
                userAgent: request.headers['user-agent']?.slice(0, 255) ?? null,
                ipAddress: request.ip ?? null,
            },
        });

        return {accessToken, refreshToken, refreshExpiresAt: expiresAt};
    }
}
