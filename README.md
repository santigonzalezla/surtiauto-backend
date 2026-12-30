# Surtiauto API

Backend de **Surtiauto by Palermo**, la tienda en línea de repuestos y productos de aseo automotriz. Cobra por escala de cantidad y el pedido se cierra por WhatsApp.

- **Tienda (pública):** catálogo con categorías, atributos propios por categoría (ancho, perfil y rin en llantas; viscosidad en aceites), compatibilidad por vehículo y búsqueda tolerante a errores de escritura.
- **Carrito:** el precio se calcula siempre en el servidor con las escalas vigentes. El pedido genera el mensaje y el enlace de WhatsApp.
- **Panel (privado):** productos, categorías y atributos, secciones del inicio, pedidos, usuarios, configuración y dashboard.
- **Medición:** cuando el equipo confirma una venta, el backend envía el evento `purchase` a GA4 por Measurement Protocol.

El frontend (Next.js en Vercel) vive en otro repositorio y consume esta API.

## Stack

| Área | Herramienta |
|---|---|
| Runtime | Node 24, NestJS 12 (ESM), TypeScript 6 |
| Datos | PostgreSQL 17, Prisma 7 con `adapter-pg`, `pg_trgm` + `unaccent` para la búsqueda |
| Archivos | Cloudflare R2: un bucket público con las imágenes y el archivo de registros cifrado (`LOG_ARCHIVE_KEY`) |
| Seguridad | helmet, CORS con allowlist, throttler, sanitize-html, argon2, JWT con refresh en cookie httpOnly |
| Observabilidad | nestjs-pino, Sentry, Terminus (health checks), Swagger + Scalar |
| Calidad | oxlint (type-aware), vitest + supertest, GitHub Actions, Dependabot |
| Paquetes | pnpm 11 (únicamente) |

## Puesta en marcha

Requisitos: Node 24, pnpm 11 y Docker.

```bash
pnpm install
cp .env.example .env              # completa los secretos (JWT_* de 32+ caracteres)
docker compose up -d              # Postgres de desarrollo en el puerto 5433
pnpm db:deploy                    # aplica las migraciones
pnpm seed                         # usuarios admin/editor (SEED_*) y catálogo de ejemplo
pnpm start:dev                    # http://localhost:5001/api
```

- Documentación interactiva: http://localhost:5001/api/docs (Scalar). Para probar rutas del panel, haz login en `POST /api/auth/login` y pega el `accessToken` en *Authentication → Bearer*.
- Especificación OpenAPI: http://localhost:5001/api/openapi.json
- Salud: `GET /api/health/live` y `GET /api/health/ready`

Sin R2 configurado la API funciona igual: la subida de imágenes responde `FILE_003` y el archivo de registros no corre. Sin GA4 no se envía el `purchase`, y sin Sentry no se reportan los errores.

## Scripts

| Script | Qué hace |
|---|---|
| `pnpm start:dev` | API con recarga en caliente |
| `pnpm build` / `pnpm start:prod` | Compila (incluye `prisma generate`) y arranca la versión compilada |
| `pnpm lint` | oxlint con reglas de tipos sobre `src/` y `test/` |
| `pnpm test` | Tests unitarios (helpers puros, reglas de precio, guards) |
| `pnpm test:e2e:db` | Levanta (o recrea limpio) el Postgres de pruebas en memoria, en el puerto 5434 |
| `pnpm test:e2e` | Suite e2e: la app completa contra el Postgres de pruebas |
| `pnpm db:migrate` | Crea una migración nueva en desarrollo |
| `pnpm db:deploy` | Aplica las migraciones pendientes |
| `pnpm db:studio` | Prisma Studio |
| `pnpm openapi:export` | Exporta el OpenAPI para generar los tipos del frontend (después de `pnpm build`) |

## Tests

```bash
pnpm test                         # unitarios, sin base de datos
pnpm test:e2e:db && pnpm test:e2e # e2e contra Postgres real
```

La suite e2e levanta la app con la misma configuración de producción (`src/app.setup.ts`) y prueba de punta a punta:
- **Auth:** cookie de refresh, rotación, CSRF por `Origin`, bloqueo tras 5 intentos y rate limit.
- **Permisos:** barrido de todas las rutas del panel: sin sesión → 401, editor en ruta de admin → 403.
- **Catálogo:** atributos por categoría, reglas de publicación, escalas, sanitización XSS y redirección de slugs.
- **Pedido por WhatsApp:** cotización con escalas, stock, confirmación que descuenta inventario, auditoría.
- **Búsqueda:** tolerancia a errores ("bosh" encuentra Bosch) y registro de búsquedas sin resultado.
- **Seguridad:** headers de helmet, CSP, CORS, límite de body y forma única de los errores.

Por seguridad, la suite solo corre contra una base cuyo nombre termine en `_test`. Nunca usa tu `.env` de desarrollo.

## Estructura

```
src/
├── main.ts / app.setup.ts     arranque; app.setup lo comparten main y la suite e2e
├── app.module.ts              módulos, guards globales (JWT → throttler → roles), filtros e interceptor
├── config/                    variables de entorno validadas con Joi (el único lugar que lee process.env)
├── common/
│   ├── exceptions/            catálogo de códigos de error y BusinessException
│   ├── filters/               toda respuesta de error sale con {statusCode, code, message}
│   ├── security/              helmet, CORS, OriginGuard (CSRF), sanitización, throttler por IP/usuario
│   ├── docs/                  Swagger + Scalar
│   └── utils/                 helpers puros genéricos
├── interfaces/                tipos que no son entidades (AuthTokens, OrderQuote, Paginated…)
├── modules/<feature>/         controller delgado + service(s) + dto/ + entities/
│   └── prisma/                PrismaService y prisma.types.ts (alias del ORM)
└── utils/                     integraciones con módulo propio: storage (R2), revalidation (Next), analytics (GA4)
prisma/                        schema, migraciones y seed
test/                          suite e2e (*.e2e-spec.ts) y sus helpers en test/support/
```

Módulos de negocio: `auth`, `user`, `category` (con atributos), `product`, `search`, `section`, `whatsapp-order`, `setting`, `consent`, `dashboard`, `audit-log`, `health` y `log-archive`.

## Convenciones

- **Nombres en inglés, claros y completos:** `cartItem`, `priceTier`, `requestError`. Nunca `c`, `e` ni `tmp`; oxlint (`id-length`) lo impide. Comentarios, logs, errores y textos en español, tuteando.
- **Estilo:** llaves Allman, 4 espacios, comillas simples, `=` y `:` alineados en bloques, guardas de una línea.
- **Entidades:** todo service devuelve una entidad `XEntity implements <ModeloPrisma>` (o una proyección con `Pick`/`Omit` del modelo). Solo las entidades y `prisma.types.ts` importan `generated/prisma`.
- **Prisma:** columnas con prefijo de tipo (`STR_`, `NUM_`, `DEC_`, `DTM_`…), tablas en UPPER_SNAKE con `@@map`, uuid + `numId` y borrado suave con `deletedAt`.
- **Errores:** las reglas de negocio lanzan `BusinessException(ErrorCode.X)`. El cliente siempre recibe un código del catálogo (`src/common/exceptions/error-codes.ts`) con su mensaje en español, nunca un error crudo del servidor.

## Errores

```json
{"statusCode": 409, "code": "STOCK_001", "message": "No hay unidades suficientes de este producto. Quedan 3.", "details": {"available": 3}, "timestamp": "…", "path": "/api/whatsapp-order"}
```

| Prefijo | Área |
|---|---|
| `AUTH_` · `USER_` | Sesión, permisos y usuarios del panel |
| `PROD_` · `TIER_` · `CAT_` · `ATTR_` | Catálogo, escalas de precio, categorías y atributos |
| `STOCK_` · `CART_` · `ORDER_` | Carrito y pedidos por WhatsApp |
| `VAL_` · `DATA_` · `FILE_` · `RATE_` · `SRV_` | Validación, datos, archivos, rate limit y errores del servidor |

`VAL_001` trae `errors` por campo para pintarlos en el formulario.

## Seguridad

- **helmet:** CSP `default-src 'none'` en la API (Scalar tiene la suya en `/api/docs`), HSTS y `noSniff`.
- **CORS:** allowlist (`surtiauto.com.co`, y además `localhost` y las previews de Vercel fuera de producción). Nunca `*`.
- **Entradas:** `ValidationPipe` con whitelist estricto, `@PlainText`/`@RichText` con sanitize-html, límite de 100 kb en el body y `hpp`.
- **Auth:** access token en el header `Authorization`. El refresh va solo en una cookie httpOnly (`sa_rt`, `path=/api/auth`), se rota en cada uso, se guarda como hash y exige un `Origin` permitido.
- **Abuso:** throttler por usuario o IP real (`trust proxy`), con límites más estrictos en login, pedidos, consentimiento y búsqueda, y bloqueo de la cuenta tras 5 intentos fallidos.
- **Logs:** redactan tokens, cookies y contraseñas.

## Registros y datos personales

- **Tablas de registro:** `AuditLog` (acciones del panel), `SearchLog`, `ErrorLog` y `ConsentRecord` (prueba del consentimiento de cookies, Ley 1581, con la IP truncada).
- **Archivo:** un cron diario (03:00, hora de Bogotá) mueve las filas de más de `LOG_RETENTION_DAYS` días (14 por defecto) a R2 privado en JSONL comprimido. Verifica la subida antes de borrar.
- **Pendiente:** un script `logs:fetch` para descargar y descomprimir un rango del archivo. Mientras tanto, los archivos se descargan desde el panel de R2.

## CI

GitHub Actions corre en cada PR y en cada push a `main`:
1. Lint, tipos, build y unitarios.
2. e2e contra un servicio de Postgres 17.
3. `pnpm audit` sin vulnerabilidades altas.

Dependabot agrupa las actualizaciones semanales.

## Despliegue

Pendiente para la fase de despliegue: Railway (API y Postgres), Cloudflare delante de la API y reglas de ciclo de vida en R2. El health check de Railway apunta a `/api/health/ready`, que responde 503 si la base de datos no contesta.

Variables de producción: ver `.env.example`. En producción `/api/docs` exige `DOCS_USER` y `DOCS_PASSWORD` (16+ caracteres), o se apaga con `DOCS_ENABLED=false`.
