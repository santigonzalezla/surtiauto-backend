import {ApiProperty} from '@nestjs/swagger';
import {IsEmail, IsString, MaxLength, MinLength} from 'class-validator';
import {Transform} from 'class-transformer';

export class LoginDto
{
    @Transform(({value}) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
    @IsEmail({}, {message: 'Escribe un correo válido'})
    @MaxLength(160)
    @ApiProperty({description: 'Correo del usuario del panel', example: 'admin@surtiauto.com.co'})
    email: string;

    @IsString()
    @MinLength(8, {message: 'La contraseña tiene al menos 8 caracteres'})
    @MaxLength(128)
    @ApiProperty({description: 'Contraseña', minLength: 8})
    password: string;
}
