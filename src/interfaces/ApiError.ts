import type {HttpStatus} from '@nestjs/common';
import type {ErrorCode} from '../common/exceptions/error-codes.js';

// Entrada del catálogo de errores
export interface ErrorDefinition
{
    code:       ErrorCode;
    httpStatus: HttpStatus;
    message:    string;   // admite {placeholders} que se llenan con los params de BusinessException
}

export interface FieldError
{
    field:    string;
    messages: string[];
}

export type ErrorParams = Record<string, string | number>;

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
