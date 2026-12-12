import {environmentVariables} from '../../config/index.js';

// ─── ORÍGENES PERMITIDOS ───────────────────────────────────────────────────────
// Los usan CORS y OriginGuard. Nunca '*': la API recibe cookies (refresh token).

const PRODUCTION_ORIGINS: RegExp[] = [
    /^https:\/\/(www\.)?surtiauto\.com\.co$/,
];

const DEVELOPMENT_ORIGINS: RegExp[] = [
    /^http:\/\/localhost:\d+$/,
    /^https:\/\/surtiauto-[\w-]+\.vercel\.app$/,   // previews de Vercel
];

const escapeForRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const allowedOriginPatterns: RegExp[] = [
    ...PRODUCTION_ORIGINS,
    ...(environmentVariables.isProduction ? [] : DEVELOPMENT_ORIGINS),
    ...environmentVariables.corsExtraOrigins.map(extraOrigin => new RegExp(`^${escapeForRegex(extraOrigin)}$`)),
];

export const isAllowedOrigin = (origin: string): boolean =>
    allowedOriginPatterns.some(originPattern => originPattern.test(origin));
