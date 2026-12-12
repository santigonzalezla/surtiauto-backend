import 'reflect-metadata';
import {writeFileSync} from 'node:fs';
import {NestFactory} from '@nestjs/core';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {AppModule} from '../../app.module.js';
import {buildOpenApiDocument} from './setup-api-docs.js';

// pnpm openapi:export → openapi.json, de donde el frontend genera sus tipos con openapi-typescript
async function exportOpenApi()
{
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {logger: false, preview: true});
    writeFileSync('openapi.json', JSON.stringify(buildOpenApiDocument(app), null, 2));
    await app.close();
    console.log('openapi.json generado');
}

await exportOpenApi();
