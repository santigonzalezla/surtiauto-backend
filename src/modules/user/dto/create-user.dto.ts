import {ApiProperty} from '@nestjs/swagger';
import {IsEmail, IsEnum, IsString, Matches, MaxLength, MinLength} from 'class-validator';
import {Transform} from 'class-transformer';
import {UserRole} from '../../../../generated/prisma/client.js';
import {PlainText} from '../../../common/security/sanitize.util.js';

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

    @IsString()
    @MinLength(12, {message: 'La contraseña debe tener al menos 12 caracteres'})
    @MaxLength(72)
    @Matches(/(?=.*[A-Za-z])(?=.*\d)/, {message: 'La contraseña debe combinar letras y números'})
    @ApiProperty({description: 'Contraseña inicial (mínimo 12 caracteres, letras y números)'})
    password: string;
}
