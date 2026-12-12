import {Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {Throttle} from '@nestjs/throttler';
import type {Request, Response} from 'express';
import {AuthService} from './auth.service.js';
import {LoginDto} from './dto/login.dto.js';
import {Public} from './decorators/public.decorator.js';
import {CurrentUser} from './decorators/current-user.decorator.js';
import {JwtRefreshGuard} from './guards/jwt-refresh.guard.js';
import {OriginGuard} from '../../common/security/origin.guard.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {clearRefreshCookie, setRefreshCookie} from './auth-cookie.util.js';
import type {LoggedUser, RefreshSession} from '../../interfaces/LoggedUser.js';

@ApiTags('Auth')
@Throttle({default: {limit: 20, ttl: 60_000}})
@Controller('auth')
export class AuthController
{
    constructor(private readonly authService: AuthService) {}

    // El access token va en el cuerpo (el frontend lo guarda solo en memoria)
    // y el refresh token en la cookie httpOnly sa_rt.
    @Public()
    @Post('login')
    @HttpCode(HttpStatus.OK)
    @Throttle({default: {limit: 6, ttl: 60_000}})
    @ApiOperation({summary: 'Iniciar sesión en el panel con correo y contraseña'})
    @ApiErrorCodes(ErrorCode.AUTH_001, ErrorCode.AUTH_004, ErrorCode.VAL_001, ErrorCode.RATE_001)
    async login(@Body() dto: LoginDto, @Req() request: Request, @Res({passthrough: true}) response: Response)
    {
        const {accessToken, refreshToken, refreshExpiresAt} = await this.authService.login(dto, request);
        setRefreshCookie(response, refreshToken, refreshExpiresAt);
        return {accessToken};
    }

    @Public()
    @UseGuards(OriginGuard, JwtRefreshGuard)
    @Post('refresh')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Renovar la sesión con la cookie (rota el refresh token)'})
    @ApiErrorCodes(ErrorCode.AUTH_002, ErrorCode.AUTH_003)
    async refresh(@CurrentUser() session: RefreshSession, @Req() request: Request, @Res({passthrough: true}) response: Response)
    {
        const {accessToken, refreshToken, refreshExpiresAt} = await this.authService.refreshTokens(session, request);
        setRefreshCookie(response, refreshToken, refreshExpiresAt);
        return {accessToken};
    }

    @Public()
    @UseGuards(OriginGuard, JwtRefreshGuard)
    @Post('logout')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Cerrar sesión (revoca el refresh token y borra la cookie)'})
    async logout(@CurrentUser() session: RefreshSession, @Res({passthrough: true}) response: Response)
    {
        clearRefreshCookie(response);
        return this.authService.logout(session);
    }

    @Get('me')
    @ApiOperation({summary: 'Datos del usuario autenticado'})
    async getProfile(@CurrentUser() user: LoggedUser)
    {
        return this.authService.getProfile(user.userId);
    }
}
