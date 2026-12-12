import {randomUUID} from 'node:crypto';
import type {IncomingMessage} from 'node:http';
import type {Params} from 'nestjs-pino';
import {environmentVariables} from '../../config/index.js';

// Datos que nunca deben aparecer en los logs
const REDACTED_PATHS = [
    'req.headers.authorization',
    'req.headers.cookie',
    'res.headers["set-cookie"]',
    '*.password',
    '*.passwordHash',
    '*.refreshToken',
    '*.accessToken',
    '*.phone',
];

const isHealthCheck = (request: IncomingMessage) => request.url?.startsWith('/api/health') ?? false;

const isDevelopment = environmentVariables.nodeEnv === 'development';

// JSON a stdout en producción (Railway lo vuelve filtrable); legible en desarrollo; silencioso en los tests (LOG_LEVEL=silent)
export const buildPinoOptions = (): Params => ({
    pinoHttp: {
        level:       isDevelopment ? 'debug' : environmentVariables.logLevel,
        genReqId:    (request) => (request.headers['x-request-id'] as string | undefined) ?? randomUUID(),
        redact:      {paths: REDACTED_PATHS, censor: '[oculto]'},
        autoLogging: {ignore: isHealthCheck},
        transport:   isDevelopment ? {target: 'pino-pretty', options: {singleLine: true}} : undefined,
    },
});
