import {applyDecorators} from '@nestjs/common';
import {IsString, Matches, MaxLength, MinLength} from 'class-validator';

// Regla de contraseña del panel: 12 a 72 caracteres (límite de argon2 cómodo) con letras y números
export const PanelPassword = () => applyDecorators(
    IsString(),
    MinLength(12, {message: 'La contraseña debe tener al menos 12 caracteres'}),
    MaxLength(72),
    Matches(/(?=.*[A-Za-z])(?=.*\d)/, {message: 'La contraseña debe combinar letras y números'}),
);
