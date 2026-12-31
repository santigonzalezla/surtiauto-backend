import type {NestExpressApplication} from '@nestjs/platform-express';
import express from 'express';
import helmet from 'helmet';
import hpp from 'hpp';
import cookieParser from 'cookie-parser';
import {environmentVariables} from '../../config/index.js';
import {isAllowedOrigin} from './allowed-origins.js';

const BODY_SIZE_LIMIT = '100kb';   // las imágenes viajan por multipart con su propio límite

// Primera capa de defensa de la API. La llama main.ts antes de registrar las rutas.
export function applySecurity(app: NestExpressApplication): void
{
    // Railway reescribe X-Forwarded-For como "cliente, IP de su edge" y llega por un balanceador interno.
    // Con 1 salto la app tomaba la IP del edge: el throttler juntaba a todos y el consentimiento guardaba otra IP.
    app.set('trust proxy', environmentVariables.trustProxyHops);
    app.disable('x-powered-by');

    app.use(helmet({
        // La API solo devuelve JSON: no debe poder cargar nada ni ser embebida. /api/docs tiene su propia CSP.
        contentSecurityPolicy:     {directives: {defaultSrc: ["'none'"], frameAncestors: ["'none'"]}},
        crossOriginResourcePolicy: {policy: 'same-site'},
        hsts:                      {maxAge: 31_536_000, includeSubDomains: true, preload: true},
        referrerPolicy:            {policy: 'no-referrer'},
    }));

    app.enableCors({
        origin: (requestOrigin, callback) =>
        {
            // Sin Origin: curl, healthchecks de Railway y server components de Next
            if (!requestOrigin) return callback(null, true);
            // Origen no permitido: simplemente no se envían los headers CORS (sin error 500)
            callback(null, isAllowedOrigin(requestOrigin));
        },
        credentials:    true,
        methods:        ['GET', 'POST', 'PATCH', 'DELETE'],
        allowedHeaders: ['Content-Type', 'Authorization'],
        maxAge:         600,
    });

    app.use(express.json({limit: BODY_SIZE_LIMIT}));
    app.use(express.urlencoded({extended: false, limit: BODY_SIZE_LIMIT}));
    app.use(hpp());            // ?sort=a&sort=b llega como un solo valor, no como array inesperado
    app.use(cookieParser());
}
