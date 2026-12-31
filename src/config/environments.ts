import 'dotenv/config';
import Joi from 'joi';

interface EnvironmentVariables
{
    PORT:                         number;
    NODE_ENV:                     'development' | 'production' | 'test';
    DATABASE_URL:                 string;
    JWT_SECRET:                   string;
    JWT_REFRESH_SECRET:           string;
    JWT_ACCESS_TOKEN_EXPIRATION:  string;
    JWT_REFRESH_TOKEN_EXPIRATION: string;
    FRONTEND_URL:                 string;
    REVALIDATE_SECRET:            string;
    // Cookie del refresh token. En producción con dominios distintos (vercel.app / railway.app) usar 'none'.
    COOKIE_SAMESITE:              'lax' | 'strict' | 'none';
    COOKIE_DOMAIN:                string;
    // Correo. MAIL_DRIVER=log (por defecto) no envía: registra el correo en el log y el panel muestra el enlace.
    // MAIL_DRIVER=resend envía con Resend y exige RESEND_API_KEY y RESEND_FROM.
    MAIL_DRIVER:                  'log' | 'resend';
    // Opcional: todos los correos van a esta dirección (pruebas; Resend sin dominio solo entrega al dueño de la cuenta)
    MAIL_REDIRECT_TO:             string;
    RESEND_API_KEY:               string;
    RESEND_FROM:                  string;
    // Cloudflare R2. Vacío en desarrollo: la subida de imágenes responde 503.
    R2_ACCOUNT_ID:                string;
    R2_BUCKET:                    string;
    R2_ACCESS_KEY_ID:             string;
    R2_SECRET_ACCESS_KEY:         string;
    R2_PUBLIC_URL:                string;
    // Bucket PRIVADO para el archivo de registros (nunca el bucket público de imágenes)
    LOG_ARCHIVE_KEY:              string;
    // Orígenes extra permitidos por CORS, separados por coma (previews de Vercel en staging)
    CORS_EXTRA_ORIGINS:           string;
    // Documentación de la API: en producción va detrás de usuario y clave
    DOCS_ENABLED:                 boolean;
    DOCS_USER:                    string;
    DOCS_PASSWORD:                string;
    // Observabilidad. SENTRY_DSN vacío en desarrollo: Sentry queda apagado.
    SENTRY_DSN:                   string;
    LOG_LEVEL:                    'debug' | 'info' | 'warn' | 'error' | 'silent';
    // Commit desplegado: Railway lo inyecta en cada deploy. La CI espera a verlo en /api/health/live para lanzar el smoke test.
    RAILWAY_GIT_COMMIT_SHA:       string;
    // Días que los registros (auditoría, búsquedas, errores, consentimientos) quedan en Postgres antes de irse a R2
    LOG_RETENTION_DAYS:           number;
    TRUST_PROXY_HOPS:             number;
    // Pedido por WhatsApp y GA4 Measurement Protocol (purchase al confirmar la venta)
    WHATSAPP_NUMBER:              string;
    GA4_MEASUREMENT_ID:           string;
    GA4_API_SECRET:               string;
}

const environmentSchema = Joi.object({
    PORT:                         Joi.number().default(5001),
    NODE_ENV:                     Joi.string().valid('development', 'production', 'test').default('development'),
    DATABASE_URL:                 Joi.string().uri().required(),
    JWT_SECRET:                   Joi.string().min(32).required(),
    JWT_REFRESH_SECRET:           Joi.string().min(32).required(),
    JWT_ACCESS_TOKEN_EXPIRATION:  Joi.string().default('15m'),
    JWT_REFRESH_TOKEN_EXPIRATION: Joi.string().default('7d'),
    FRONTEND_URL:                 Joi.string().uri().required(),
    REVALIDATE_SECRET:            Joi.string().min(16).required(),
    COOKIE_SAMESITE:              Joi.string().valid('lax', 'strict', 'none').default('lax'),
    COOKIE_DOMAIN:                Joi.string().allow('').default(''),
    MAIL_DRIVER:                  Joi.string().valid('log', 'resend').default('log'),
    MAIL_REDIRECT_TO:             Joi.string().email().allow('').default(''),
    RESEND_API_KEY:               Joi.string().allow('').default(''),
    RESEND_FROM:                  Joi.string().allow('').default(''),
    R2_ACCOUNT_ID:                Joi.string().allow('').default(''),
    R2_BUCKET:                    Joi.string().allow('').default(''),
    R2_ACCESS_KEY_ID:             Joi.string().allow('').default(''),
    R2_SECRET_ACCESS_KEY:         Joi.string().allow('').default(''),
    R2_PUBLIC_URL:                Joi.string().allow('').default(''),
    // 32 bytes en hex (openssl rand -hex 32): cifra el archivo de registros antes de subirlo al bucket público
    LOG_ARCHIVE_KEY:              Joi.string().pattern(/^[0-9a-f]{64}$/i).allow('').default(''),
    CORS_EXTRA_ORIGINS:           Joi.string().allow('').default(''),
    DOCS_ENABLED:                 Joi.boolean().default(true),
    DOCS_USER:                    Joi.string().allow('').default(''),
    DOCS_PASSWORD:                Joi.string().allow('').default(''),
    SENTRY_DSN:                   Joi.string().allow('').default(''),
    LOG_LEVEL:                    Joi.string().valid('debug', 'info', 'warn', 'error', 'silent').default('info'),
    RAILWAY_GIT_COMMIT_SHA:       Joi.string().allow('').default('local'),
    LOG_RETENTION_DAYS:           Joi.number().integer().min(1).default(14),
    // Proxies delante de la app: Railway son 2 (su edge público + el balanceador interno)
    TRUST_PROXY_HOPS:             Joi.number().integer().min(0).max(5).default(2),
    WHATSAPP_NUMBER:              Joi.string().pattern(/^\d{10,15}$/).required(),
    GA4_MEASUREMENT_ID:           Joi.string().allow('').default(''),
    GA4_API_SECRET:               Joi.string().allow('').default(''),
})
    // En producción la documentación exige credenciales: sin ellas no arranca
    .when(Joi.object({NODE_ENV: Joi.valid('production'), DOCS_ENABLED: Joi.valid(true)}).unknown(), {
        // oxlint-disable-next-line unicorn/no-thenable -- es la opción `then` de Joi.when, no una promesa
        then: Joi.object({DOCS_USER: Joi.string().min(3).required(), DOCS_PASSWORD: Joi.string().min(16).required()}),
    })
    // Con Resend encendido, sin clave o remitente no arranca (mejor que fallar al invitar)
    .when(Joi.object({MAIL_DRIVER: Joi.valid('resend')}).unknown(), {
        // oxlint-disable-next-line unicorn/no-thenable -- es la opción `then` de Joi.when, no una promesa
        then: Joi.object({RESEND_API_KEY: Joi.string().min(10).required(), RESEND_FROM: Joi.string().min(5).required()}),
    })
    .unknown();

const {error, value} = environmentSchema.validate({...process.env});

if (error) throw new Error(`Invalid environment variables: ${error.message}`);

const validatedEnvironment = value as EnvironmentVariables;

// Una URL pegada con '/' al final arma rutas con doble barra y orígenes que nunca coinciden con el header Origin
const withoutTrailingSlash = (url: string): string => url.replace(/\/+$/, '');

export const environmentVariables = {
    port:                      validatedEnvironment.PORT,
    nodeEnv:                   validatedEnvironment.NODE_ENV,
    databaseUrl:               validatedEnvironment.DATABASE_URL,
    jwtSecret:                 validatedEnvironment.JWT_SECRET,
    jwtRefreshSecret:          validatedEnvironment.JWT_REFRESH_SECRET,
    jwtAccessTokenExpiration:  validatedEnvironment.JWT_ACCESS_TOKEN_EXPIRATION,
    jwtRefreshTokenExpiration: validatedEnvironment.JWT_REFRESH_TOKEN_EXPIRATION,
    frontendUrl:               withoutTrailingSlash(validatedEnvironment.FRONTEND_URL),
    revalidateSecret:          validatedEnvironment.REVALIDATE_SECRET,
    cookieSameSite:            validatedEnvironment.COOKIE_SAMESITE,
    cookieDomain:              validatedEnvironment.COOKIE_DOMAIN,
    isProduction:              validatedEnvironment.NODE_ENV === 'production',
    mailDriver:                validatedEnvironment.MAIL_DRIVER,
    mailRedirectTo:            validatedEnvironment.MAIL_REDIRECT_TO,
    resendApiKey:              validatedEnvironment.RESEND_API_KEY,
    resendFrom:                validatedEnvironment.RESEND_FROM,
    r2AccountId:               validatedEnvironment.R2_ACCOUNT_ID,
    r2Bucket:                  validatedEnvironment.R2_BUCKET,
    r2AccessKeyId:             validatedEnvironment.R2_ACCESS_KEY_ID,
    r2SecretAccessKey:         validatedEnvironment.R2_SECRET_ACCESS_KEY,
    r2PublicUrl:               validatedEnvironment.R2_PUBLIC_URL,
    logArchiveKey:             validatedEnvironment.LOG_ARCHIVE_KEY,
    corsExtraOrigins:          validatedEnvironment.CORS_EXTRA_ORIGINS.split(',').map(origin => withoutTrailingSlash(origin.trim())).filter(Boolean),
    docsEnabled:               validatedEnvironment.DOCS_ENABLED,
    docsUser:                  validatedEnvironment.DOCS_USER,
    docsPassword:              validatedEnvironment.DOCS_PASSWORD,
    sentryDsn:                 validatedEnvironment.SENTRY_DSN,
    logLevel:                  validatedEnvironment.LOG_LEVEL,
    releaseSha:                validatedEnvironment.RAILWAY_GIT_COMMIT_SHA || 'local',
    logRetentionDays:          validatedEnvironment.LOG_RETENTION_DAYS,
    trustProxyHops:            validatedEnvironment.TRUST_PROXY_HOPS,
    whatsappNumber:            validatedEnvironment.WHATSAPP_NUMBER,
    ga4MeasurementId:          validatedEnvironment.GA4_MEASUREMENT_ID,
    ga4ApiSecret:              validatedEnvironment.GA4_API_SECRET,
};
