import {defineConfig} from 'vitest/config';

// Smoke test contra la API desplegada (SMOKE_API_BASE_URL). No carga config/ ni Prisma: solo hace fetch.
export default defineConfig({
    test: {
        globals:     true,
        root:        './',
        include:     ['test-production/**/*.smoke-spec.ts'],
        testTimeout: 20_000,
        retry:       1,
    },
});
