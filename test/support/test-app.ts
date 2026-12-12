import {NestFactory} from '@nestjs/core';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {Logger} from 'nestjs-pino';
import request from 'supertest';
import {AppModule} from '../../src/app.module.js';
import {APP_CREATE_OPTIONS, configureApp} from '../../src/app.setup.js';
import {PrismaService} from '../../src/modules/prisma/prisma.service.js';

export interface TestApp
{
    app:    NestExpressApplication;
    // Acceso directo a la base para preparar datos que la API no permite crear (imágenes sin R2) y para verificar efectos
    prisma: PrismaService;
    api:    () => ReturnType<typeof request>;
    close:  () => Promise<void>;
}

// Una app por archivo de test: la misma configuración que main.ts y un rate limit en memoria propio
export async function createTestApp(): Promise<TestApp>
{
    const app = await NestFactory.create<NestExpressApplication>(AppModule, APP_CREATE_OPTIONS);
    app.useLogger(app.get(Logger));
    configureApp(app);
    await app.init();

    const httpServer = app.getHttpServer();
    return {
        app,
        prisma: app.get(PrismaService),
        api:    () => request(httpServer),
        close:  () => app.close(),
    };
}
