import './instrument.js';   // Sentry: siempre el primer import
import {NestFactory} from '@nestjs/core';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {Logger} from 'nestjs-pino';
import {AppModule} from './app.module.js';
import {environmentVariables} from './config/index.js';
import {APP_CREATE_OPTIONS, configureApp} from './app.setup.js';

async function bootstrap()
{
    // bufferLogs hasta que pino esté listo
    const app    = await NestFactory.create<NestExpressApplication>(AppModule, APP_CREATE_OPTIONS);
    const logger = app.get(Logger);

    app.useLogger(logger);
    configureApp(app);
    app.enableShutdownHooks();

    await app.listen(environmentVariables.port, '0.0.0.0');
    logger.log(`Servidor corriendo en el puerto ${environmentVariables.port}`);
}

await bootstrap();
