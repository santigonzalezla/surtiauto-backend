// Variables de la suite e2e. Se fijan TODAS las que tocan servicios externos: dotenv no pisa
// variables ya definidas, así el .env de desarrollo nunca se cuela (ni su base ni sus llaves de R2).

const DEFAULT_TEST_DATABASE_URL = 'postgresql://surtiauto:surtiauto@localhost:5434/surtiauto_test';

export const TEST_ENVIRONMENT: Record<string, string> = {
    NODE_ENV:                     'test',
    DATABASE_URL:                 process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL,
    JWT_SECRET:                   'secreto-de-pruebas-de-al-menos-32-caracteres',
    JWT_REFRESH_SECRET:           'otro-secreto-de-pruebas-de-al-menos-32-caracteres',
    JWT_ACCESS_TOKEN_EXPIRATION:  '15m',
    JWT_REFRESH_TOKEN_EXPIRATION: '7d',
    // Puerto cerrado: la revalidación falla al instante y solo deja un warning
    FRONTEND_URL:                 'http://127.0.0.1:9',
    REVALIDATE_SECRET:            'revalidacion-de-pruebas',
    COOKIE_SAMESITE:              'lax',
    COOKIE_DOMAIN:                '',
    MAIL_DRIVER:                  'log',
    MAIL_REDIRECT_TO:             '',
    RESEND_API_KEY:               '',
    RESEND_FROM:                  '',
    R2_ACCOUNT_ID:                '',
    R2_BUCKET:                    '',
    R2_ACCESS_KEY_ID:             '',
    R2_SECRET_ACCESS_KEY:         '',
    R2_PUBLIC_URL:                '',
    R2_LOGS_BUCKET:               '',
    CORS_EXTRA_ORIGINS:           '',
    DOCS_ENABLED:                 'true',
    DOCS_USER:                    '',
    DOCS_PASSWORD:                '',
    SENTRY_DSN:                   '',
    LOG_LEVEL:                    'silent',
    LOG_RETENTION_DAYS:           '14',
    WHATSAPP_NUMBER:              '573001112233',
    GA4_MEASUREMENT_ID:           '',
    GA4_API_SECRET:               '',
    SEED_ADMIN_EMAIL:             'admin@surtiauto.test',
    SEED_ADMIN_PASSWORD:          'clave-admin-pruebas-1',
    SEED_EDITOR_EMAIL:            'editor@surtiauto.test',
    SEED_EDITOR_PASSWORD:         'clave-editor-pruebas-1',
};

// Freno de seguridad: la suite borra la base completa, así que solo corre contra una base *_test
export function assertIsTestDatabase(databaseUrl: string): void
{
    const databaseName = new URL(databaseUrl).pathname.slice(1);
    if (!databaseName.endsWith('_test'))
        throw new Error(`La suite e2e borra la base de datos: "${databaseName}" no termina en _test. Usa TEST_DATABASE_URL.`);
}
