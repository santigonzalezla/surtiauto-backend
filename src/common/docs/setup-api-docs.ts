import type {NestExpressApplication} from '@nestjs/platform-express';
import type {Request, Response} from 'express';
import {DocumentBuilder, SwaggerModule, type OpenAPIObject} from '@nestjs/swagger';
import {apiReference} from '@scalar/nestjs-api-reference';
import basicAuth from 'express-basic-auth';
import helmet from 'helmet';
import {environmentVariables} from '../../config/index.js';

export const buildOpenApiDocument = (app: NestExpressApplication): OpenAPIObject =>
{
    const documentConfig = new DocumentBuilder()
        .setTitle('Surtiauto API')
        .setDescription('API de Surtiauto by Palermo. Todo error responde {statusCode, code, message}; los códigos están en common/exceptions/error-codes.ts.')
        .setVersion('1.0')
        .addBearerAuth({type: 'http', scheme: 'bearer', bearerFormat: 'JWT'})
        .build();

    return SwaggerModule.createDocument(app, documentConfig);
};

const SCALAR_CSP_DIRECTIVES = {
    defaultSrc:     ["'self'"],
    scriptSrc:      ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
    styleSrc:       ["'self'", "'unsafe-inline'", 'https:'],
    fontSrc:        ["'self'", 'https:', 'data:'],
    imgSrc:         ["'self'", 'https:', 'data:'],
    connectSrc:     ["'self'", 'https://cdn.jsdelivr.net'],
    workerSrc:      ["'self'", 'blob:'],
    frameAncestors: ["'none'"],
};

// OpenAPI en /api/openapi.json y la interfaz Scalar en /api/docs.
// En producción ambos van detrás de usuario y clave (DOCS_USER / DOCS_PASSWORD).
export function setupApiDocs(app: NestExpressApplication): void
{
    if (!environmentVariables.docsEnabled) return;

    const openApiDocument = buildOpenApiDocument(app);
    const docsPaths       = ['/api/docs', '/api/openapi.json'];

    if (environmentVariables.isProduction)
        app.use(docsPaths, basicAuth({users: {[environmentVariables.docsUser]: environmentVariables.docsPassword}, challenge: true}));

    app.use('/api/openapi.json', (_request: Request, response: Response) => response.json(openApiDocument));

    // Scalar arranca con un <script type="module"> inline que importa su bundle de jsDelivr.
    // Esta CSP reemplaza la global (default-src 'none') solo en esta ruta; desactivarla con false no basta,
    // porque el header de la capa global ya quedó puesto.
    app.use('/api/docs', helmet({contentSecurityPolicy: {directives: SCALAR_CSP_DIRECTIVES}}), apiReference({url: '/api/openapi.json', pageTitle: 'Surtiauto API'}));
}

