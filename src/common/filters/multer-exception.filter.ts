import {ArgumentsHost, Catch, ExceptionFilter, Injectable, Logger} from '@nestjs/common';
import type {Request, Response} from 'express';
import {MulterError} from 'multer';
import {ERROR_CATALOG} from '../exceptions/error-codes.js';
import {buildErrorBody} from '../exceptions/error-body.util.js';

// MulterError no es HttpException: sin este filtro Nest lo trataría como 500.
@Injectable()
@Catch(MulterError)
export class MulterExceptionFilter implements ExceptionFilter
{
    private readonly logger = new Logger(MulterExceptionFilter.name);

    catch(exception: MulterError, host: ArgumentsHost)
    {
        const httpContext     = host.switchToHttp();
        const response        = httpContext.getResponse<Response>();
        const request         = httpContext.getRequest<Request>();
        const errorDefinition = exception.code === 'LIMIT_FILE_SIZE' ? ERROR_CATALOG.FILE_001 : ERROR_CATALOG.FILE_002;

        this.logger.warn(`MulterError ${exception.code} → ${errorDefinition.code}`);
        response.status(errorDefinition.httpStatus).json(buildErrorBody(request, errorDefinition));
    }
}
