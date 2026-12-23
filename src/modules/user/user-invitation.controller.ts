import {Body, Controller, HttpCode, HttpStatus, Post} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {Throttle} from '@nestjs/throttler';
import {UserInvitationService} from './user-invitation.service.js';
import {AcceptInvitationDto, InvitationTokenDto} from './dto/invitation.dto.js';
import {Public} from '../auth/decorators/public.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';

// Público: la persona invitada abre el enlace del correo y elige su contraseña.
// Límite bajo por IP: el token no se adivina, pero no se deja probar a ciegas.
@ApiTags('Auth')
@Public()
@Throttle({default: {limit: 10, ttl: 60_000}})
@Controller('auth/invitation')
export class UserInvitationController
{
    constructor(private readonly userInvitationService: UserInvitationService) {}

    @Post('check')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Validar un enlace de invitación y ver a quién pertenece'})
    @ApiErrorCodes(ErrorCode.INVITE_001, ErrorCode.VAL_001)
    async check(@Body() dto: InvitationTokenDto)
    {
        return this.userInvitationService.preview(dto.token);
    }

    @Post('accept')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Crear la contraseña desde el enlace de invitación'})
    @ApiErrorCodes(ErrorCode.INVITE_001, ErrorCode.VAL_001)
    async accept(@Body() dto: AcceptInvitationDto)
    {
        return this.userInvitationService.accept(dto.token, dto.password);
    }
}
