import {ApiProperty} from '@nestjs/swagger';
import {IsString, Matches} from 'class-validator';
import {PanelPassword} from './panel-password.decorator.js';

// El token va en el cuerpo (POST), nunca en la URL de la API: así no queda en los registros de peticiones
export class InvitationTokenDto
{
    @IsString()
    @Matches(/^[A-Za-z0-9_-]{40,60}$/, {message: 'El enlace no es válido'})
    @ApiProperty({description: 'Token del enlace de invitación'})
    token: string;
}

export class AcceptInvitationDto extends InvitationTokenDto
{
    @PanelPassword()
    @ApiProperty({description: 'Contraseña que elige la persona (mínimo 12 caracteres, letras y números)'})
    password: string;
}
