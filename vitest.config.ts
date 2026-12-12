import {defineConfig} from 'vitest/config';
import {TEST_ENVIRONMENT} from './test/support/test-environment.js';

// Tests unitarios: sin base de datos. Llevan el mismo entorno fijo que la suite e2e porque importar
// un service carga config/ (validado con Joi): así nunca dependen del .env local, que en la CI no existe.
export default defineConfig({
    resolve: {tsconfigPaths: true},
    test: {
        globals: true,
        root:    './',
        include: ['src/**/*.spec.ts'],
        env:     TEST_ENVIRONMENT,
    },
});
