import {HttpException} from '@nestjs/common';
import {ERROR_CATALOG, ErrorCode, type ErrorDefinition} from './error-codes.js';
import {fillPlaceholders} from '../utils/fill-placeholders.util.js';

export interface FieldError
{
    field:    string;
    messages: string[];
}

export type ErrorParams = Record<string, string | number>;

// Excepción de negocio: siempre lleva un código del catálogo.
// Uso: throw new BusinessException(ErrorCode.STOCK_001, {available: product.stock});
export class BusinessException extends HttpException
{
    readonly errorDefinition: ErrorDefinition;
    readonly details?:        ErrorParams;
    readonly fieldErrors?:    FieldError[];

    constructor(code: ErrorCode, params: ErrorParams = {}, fieldErrors?: FieldError[])
    {
        const errorDefinition = ERROR_CATALOG[code];
        super(fillPlaceholders(errorDefinition.message, params), errorDefinition.httpStatus);

        this.errorDefinition = errorDefinition;
        this.details         = Object.keys(params).length > 0 ? params : undefined;
        this.fieldErrors     = fieldErrors;
    }
}
