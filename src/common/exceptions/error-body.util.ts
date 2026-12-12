import type {Request} from 'express';
import type {ErrorBody, ErrorDefinition} from '../../interfaces/ApiError.js';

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
