import {Catch, Injectable, Logger, type ArgumentsHost, type ExceptionFilter} from '@nestjs/common';
import type {Request, Response} from 'express';
import {SentryExceptionCaptured} from '@sentry/nestjs';
import {ERROR_CATALOG} from '../exceptions/error-codes.js';
import {buildErrorBody} from '../exceptions/error-body.util.js';
import {PrismaService} from '../../modules/prisma/prisma.service.js';

// Último recurso: todo lo que nadie más atrapó es un bug. El cliente recibe SRV_000,
// el stack va al log y queda una fila en ErrorLog (sin body ni datos personales).
@Injectable()
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter
{
    private readonly logger = new Logger(GlobalExceptionFilter.name);

    constructor(private readonly prisma: PrismaService) {}

    // Reporta a Sentry solo lo que llega aquí (bugs reales); los BusinessException 4xx nunca pasan por este filtro
    @SentryExceptionCaptured()
    catch(exception: unknown, host: ArgumentsHost)
    {
        const httpContext     = host.switchToHttp();
        const response        = httpContext.getResponse<Response>();
        const request         = httpContext.getRequest<Request & {id?: string}>();
        const errorDefinition = ERROR_CATALOG.SRV_000;
        const errorMessage    = exception instanceof Error ? exception.message : String(exception);

        this.logger.error(`Error no controlado ${request.method} ${request.url}: ${errorMessage}`, exception instanceof Error ? exception.stack : undefined);
        void this.recordError(request, errorMessage);

        response.status(errorDefinition.httpStatus).json(buildErrorBody(request, errorDefinition));
    }

    // Si la base de datos es justo lo que falló, el registro no debe tumbar la respuesta
    private async recordError(request: Request & {id?: string}, errorMessage: string): Promise<void>
    {
        try
        {
            await this.prisma.errorLog.create({
                data: {
                    code:       ERROR_CATALOG.SRV_000.code,
                    httpStatus: ERROR_CATALOG.SRV_000.httpStatus,
                    method:     request.method,
                    path:       request.path,
                    requestId:  request.id ? String(request.id) : null,
                    message:    errorMessage.slice(0, 500),
                },
            });
        }
        catch (recordingError)
        {
            this.logger.error('recordError → failed', recordingError as Error);
        }
    }
}
