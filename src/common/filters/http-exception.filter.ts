import {ArgumentsHost, Catch, ExceptionFilter, HttpException, Injectable, Logger} from '@nestjs/common';
import type {Request, Response} from 'express';
import {BusinessException} from '../exceptions/business.exception.js';
import {errorDefinitionFromStatus} from '../exceptions/error-codes.js';
import {buildErrorBody} from '../exceptions/error-body.util.js';

// BusinessException ya trae su código; las excepciones propias de Nest
// (ruta inexistente, throttler, payload grande...) se traducen por su status.
@Injectable()
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter
{
    private readonly logger = new Logger(HttpExceptionFilter.name);

    catch(exception: HttpException, host: ArgumentsHost)
    {
        const httpContext = host.switchToHttp();
        const response    = httpContext.getResponse<Response>();
        const request     = httpContext.getRequest<Request>();

        if (exception instanceof BusinessException)
        {
            this.logger.warn(`${exception.errorDefinition.code} ${request.method} ${request.url}`);
            response.status(exception.errorDefinition.httpStatus).json(buildErrorBody(request, exception.errorDefinition, exception.message, {
                details: exception.details,
                errors:  exception.fieldErrors,
            }));
            return;
        }

        const errorDefinition = errorDefinitionFromStatus(exception.getStatus());
        this.logger.warn(`${errorDefinition.code} (${exception.getStatus()} ${exception.name}) ${request.method} ${request.url}`);
        response.status(errorDefinition.httpStatus).json(buildErrorBody(request, errorDefinition));
    }
}
