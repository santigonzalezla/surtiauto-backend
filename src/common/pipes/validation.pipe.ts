import {ValidationPipe, type ValidationError} from '@nestjs/common';
import {BusinessException} from '../exceptions/business.exception.js';
import type {FieldError} from '../../interfaces/ApiError.js';
import {ErrorCode} from '../exceptions/error-codes.js';

// Mensajes por defecto de class-validator que el cliente sí puede ver: se traducen
const CONSTRAINT_MESSAGES: Record<string, string> = {
    whitelistValidation: 'Este campo no está permitido.',
    isUuid:              'El identificador no es válido.',
    isInt:               'Debe ser un número entero.',
    isString:            'Debe ser un texto.',
    isBoolean:           'Debe ser sí o no.',
};

// Aplana los errores anidados (escalas de precio, imágenes...) a "priceTiers.0.unitPrice"
export const flattenValidationErrors = (validationErrors: ValidationError[], parentPath = ''): FieldError[] =>
    validationErrors.flatMap(validationError =>
    {
        const fieldPath   = parentPath ? `${parentPath}.${validationError.property}` : validationError.property;
        const ownMessages = Object.entries(validationError.constraints ?? {}).map(([constraintName, message]) => CONSTRAINT_MESSAGES[constraintName] ?? message);
        const ownErrors   = ownMessages.length > 0 ? [{field: fieldPath, messages: ownMessages}] : [];
        return [...ownErrors, ...flattenValidationErrors(validationError.children ?? [], fieldPath)];
    });

// whitelist + forbidNonWhitelisted: un campo extra en el body responde VAL_001
export const buildValidationPipe = () => new ValidationPipe({
    whitelist:            true,
    forbidNonWhitelisted: true,
    transform:            true,
    exceptionFactory:     (validationErrors: ValidationError[]) =>
        new BusinessException(ErrorCode.VAL_001, {}, flattenValidationErrors(validationErrors)),
});
