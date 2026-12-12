import {CallHandler, ExecutionContext, Injectable, NestInterceptor} from '@nestjs/common';
import {catchError, Observable, throwError, timeout, TimeoutError} from 'rxjs';
import {BusinessException} from '../exceptions/business.exception.js';
import {ErrorCode} from '../exceptions/error-codes.js';

const REQUEST_TIMEOUT_MS = 10_000;

// Una petición colgada no debe retener la conexión: a los 10 s responde SRV_001
@Injectable()
export class TimeoutInterceptor implements NestInterceptor
{
    intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown>
    {
        return next.handle().pipe(
            timeout(REQUEST_TIMEOUT_MS),
            catchError(streamError => throwError(() => (streamError instanceof TimeoutError ? new BusinessException(ErrorCode.SRV_001) : streamError))),
        );
    }
}
