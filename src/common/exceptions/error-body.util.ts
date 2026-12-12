import type {Request} from 'express';
import type {ErrorDefinition} from './error-codes.js';
import type {ErrorParams, FieldError} from './business.exception.js';

// Forma única de toda respuesta de error de la API
export interface ErrorBody
{
    statusCode: number;
    code:       string;
    message:    string;
    details?:   ErrorParams;
    errors?:    FieldError[];
    timestamp:  string;
    path:       string;
}

export const buildErrorBody = (
    request:         Request,
    errorDefinition: ErrorDefinition,
    message:         string = errorDefinition.message,
    extra:           Pick<ErrorBody, 'details' | 'errors'> = {},
): ErrorBody => ({
    statusCode: errorDefinition.httpStatus,
    code:       errorDefinition.code,
    message,
    ...(extra.details && {details: extra.details}),
    ...(extra.errors  && {errors:  extra.errors}),
    timestamp:  new Date().toISOString(),
    path:       request.originalUrl.split('?')[0],   // sin query string: puede traer datos del cliente
});
