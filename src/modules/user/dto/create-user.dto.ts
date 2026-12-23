import {ApiProperty} from '@nestjs/swagger';
import {IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength} from 'class-validator';
import {Transform} from 'class-transformer';
import {PlainText} from '../../../common/security/sanitize.util.js';
import {UserRole} from '../entities/user.entity.js';
import {PanelPassword} from './panel-password.decorator.js';

export class CreateUserDto
{
    @Transform(({value}) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
    @IsEmail({}, {message: 'Escribe un correo válido'})
    @MaxLength(160)
    @ApiProperty({description: 'Correo con el que inicia sesión', example: 'ventas@surtiauto.com.co'})
    email: string;

    @PlainText()
    @IsString()
    @MinLength(2)
    @MaxLength(60)
    @ApiProperty({description: 'Nombre'})
    firstName: string;

    @PlainText()
    @IsString()
    @MinLength(2)
    @MaxLength(60)
    @ApiProperty({description: 'Apellido'})
    lastName: string;

    @IsEnum(UserRole)
    @ApiProperty({description: 'Rol en el panel', enum: UserRole})
    role: UserRole;

    // Sin contraseña, la cuenta se crea con una invitación: la persona la elige desde el enlace del correo
    @PanelPassword()
    @IsOptional()
    @ApiProperty({description: 'Contraseña inicial (mínimo 12 caracteres, letras y números). Sin ella se envía una invitación.', required: false})
    password?: string;
}
