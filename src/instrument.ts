import * as Sentry from '@sentry/nestjs';
import {environmentVariables} from './config/index.js';

// Debe importarse antes que cualquier otro módulo (primera línea de main.ts).
// Sin SENTRY_DSN (desarrollo) Sentry queda apagado. Por defecto no envía IPs, cookies ni headers de autenticación.
Sentry.init({
    dsn:              environmentVariables.sentryDsn || undefined,
    enabled:          Boolean(environmentVariables.sentryDsn),
    environment:      environmentVariables.nodeEnv,
    tracesSampleRate: 0.1,
});
