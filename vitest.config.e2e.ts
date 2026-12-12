import {defineConfig} from 'vitest/config';
import {TEST_ENVIRONMENT} from './test/support/test-environment.js';

// Suite e2e: la app Nest completa contra un Postgres real (pnpm test:e2e:db en local, un servicio en la CI)
export default defineConfig({
    resolve: {tsconfigPaths: true},
    test: {
        globals:         true,
        root:            './',
        include:         ['test/**/*.e2e-spec.ts'],
        env:             TEST_ENVIRONMENT,
        globalSetup:     ['./test/support/global-setup.ts'],
        // Todos los archivos comparten la base: uno a la vez evita que se pisen los datos
        fileParallelism: false,
        testTimeout:     20_000,
        hookTimeout:     60_000,
    },
});
