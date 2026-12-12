import type {NestExpressApplication} from '@nestjs/platform-express';
import {applySecurity} from './common/security/apply-security.js';
import {buildValidationPipe} from './common/pipes/validation.pipe.js';
import {setupApiDocs} from './common/docs/setup-api-docs.js';

// Opciones de NestFactory.create compartidas: bodyParser propio en applySecurity (con límite de tamaño)
export const APP_CREATE_OPTIONS = {bodyParser: false, bufferLogs: true} as const;

// Configuración de la app que comparten main.ts y la suite e2e: así los tests prueban exactamente lo que corre en producción.
export function configureApp(app: NestExpressApplication): void
{
    applySecurity(app);
    app.setGlobalPrefix('api');
    app.useGlobalPipes(buildValidationPipe());
    setupApiDocs(app);
}
