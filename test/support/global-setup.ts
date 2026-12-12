import {execFileSync} from 'node:child_process';
import {assertIsTestDatabase, TEST_ENVIRONMENT} from './test-environment.js';

// Una vez por corrida: aplica las migraciones pendientes y el seed (idempotente). No borra nada:
// la base limpia la da pnpm test:e2e:db (contenedor en memoria recreado) o el servicio nuevo de la CI,
// y los tests crean datos con sufijo único, así toleran correr varias veces sobre la misma base.
export default function setup(): void
{
    assertIsTestDatabase(TEST_ENVIRONMENT.DATABASE_URL);

    const commandOptions = {env: {...process.env, ...TEST_ENVIRONMENT}, stdio: 'pipe' as const};
    try
    {
        execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], commandOptions);
        execFileSync('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], commandOptions);
    }
    catch (setupError)
    {
        const output = (setupError as {stderr?: Buffer; stdout?: Buffer});
        throw new Error(`No se pudo preparar la base de pruebas. ¿Corriste pnpm test:e2e:db?\n${output.stderr?.toString() ?? ''}${output.stdout?.toString() ?? ''}`);
    }
}
