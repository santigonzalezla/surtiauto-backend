import {applyDecorators} from '@nestjs/common';
import {ApiResponse} from '@nestjs/swagger';
import {ERROR_CATALOG, type ErrorCode} from '../exceptions/error-codes.js';

// Documenta en Swagger los códigos de error que puede devolver un endpoint.
// Uso: @ApiErrorCodes(ErrorCode.STOCK_001, ErrorCode.PROD_001)
export const ApiErrorCodes = (...errorCodes: ErrorCode[]) =>
{
    const codesByStatus = new Map<number, ErrorCode[]>();
    for (const errorCode of errorCodes)
    {
        const httpStatus = ERROR_CATALOG[errorCode].httpStatus;
        codesByStatus.set(httpStatus, [...(codesByStatus.get(httpStatus) ?? []), errorCode]);
    }

    return applyDecorators(
        ...[...codesByStatus.entries()].map(([httpStatus, statusCodes]) => ApiResponse({
            status:      httpStatus,
            description: statusCodes.map(errorCode => `${errorCode}: ${ERROR_CATALOG[errorCode].message}`).join(' · '),
        })),
    );
};
