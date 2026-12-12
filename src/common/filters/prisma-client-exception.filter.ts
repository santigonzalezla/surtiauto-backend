import {ArgumentsHost, Catch, ExceptionFilter, Injectable, Logger} from '@nestjs/common';
import type {Request, Response} from 'express';
import {Prisma} from '../../../generated/prisma/client.js';
import {ERROR_CATALOG, ErrorCode} from '../exceptions/error-codes.js';
import {buildErrorBody} from '../exceptions/error-body.util.js';

// El mapeo de códigos de Prisma vive SOLO aquí. El mensaje técnico de Prisma va al log, nunca al cliente.
const PRISMA_TO_ERROR_CODE: Record<string, ErrorCode> = {
    P2002: ErrorCode.DATA_002,   // registro duplicado
    P2003: ErrorCode.DATA_003,   // relación inexistente
    P2025: ErrorCode.DATA_001,   // no encontrado
    P2011: ErrorCode.VAL_001,    // valor obligatorio nulo
    P2012: ErrorCode.VAL_001,    // falta un valor obligatorio
};

@Injectable()
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaClientExceptionFilter implements ExceptionFilter
{
    private readonly logger = new Logger(PrismaClientExceptionFilter.name);

    catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost)
    {
        const httpContext     = host.switchToHttp();
        const response        = httpContext.getResponse<Response>();
        const request         = httpContext.getRequest<Request>();
        const errorCode       = PRISMA_TO_ERROR_CODE[exception.code] ?? ErrorCode.SRV_000;
        const errorDefinition = ERROR_CATALOG[errorCode];

        const technicalMessage = exception.message.replace(/\n/g, ' ');
        if (errorCode === ErrorCode.SRV_000) this.logger.error(`Prisma ${exception.code} sin mapeo ${request.method} ${request.url}: ${technicalMessage}`);
        else                                 this.logger.warn(`Prisma ${exception.code} → ${errorCode} ${request.method} ${request.url}`);

        response.status(errorDefinition.httpStatus).json(buildErrorBody(request, errorDefinition));
    }
}
