import {Module} from '@nestjs/common';
import {APP_FILTER, APP_GUARD, APP_INTERCEPTOR} from '@nestjs/core';
import {ThrottlerModule} from '@nestjs/throttler';
import {ScheduleModule} from '@nestjs/schedule';
import {LoggerModule} from 'nestjs-pino';
import {SentryModule} from '@sentry/nestjs/setup';
import {buildPinoOptions} from './common/logging/pino-options.js';
import {PrismaModule} from './modules/prisma/prisma.module.js';
import {StorageModule} from './utils/storage/storage.module.js';
import {RevalidationModule} from './utils/revalidation/revalidation.module.js';
import {MailModule} from './utils/mail/mail.module.js';
import {AuthModule} from './modules/auth/auth.module.js';
import {UserModule} from './modules/user/user.module.js';
import {CategoryModule} from './modules/category/category.module.js';
import {ProductModule} from './modules/product/product.module.js';
import {SearchModule} from './modules/search/search.module.js';
import {SectionModule} from './modules/section/section.module.js';
import {WhatsAppOrderModule} from './modules/whatsapp-order/whatsapp-order.module.js';
import {SettingModule} from './modules/setting/setting.module.js';
import {ConsentModule} from './modules/consent/consent.module.js';
import {DashboardModule} from './modules/dashboard/dashboard.module.js';
import {AuditLogModule} from './modules/audit-log/audit-log.module.js';
import {HealthModule} from './modules/health/health.module.js';
import {LogArchiveModule} from './modules/log-archive/log-archive.module.js';
import {JwtAuthGuard} from './modules/auth/guards/jwt-auth.guard.js';
import {RolesGuard} from './modules/auth/guards/roles.guard.js';
import {ThrottlerBehindProxyGuard} from './common/security/throttler-behind-proxy.guard.js';
import {TimeoutInterceptor} from './common/interceptors/timeout.interceptor.js';
import {GlobalExceptionFilter} from './common/filters/global-exception.filter.js';
import {HttpExceptionFilter} from './common/filters/http-exception.filter.js';
import {PrismaClientExceptionFilter} from './common/filters/prisma-client-exception.filter.js';
import {MulterExceptionFilter} from './common/filters/multer-exception.filter.js';

@Module({
    imports: [
        // ─── INFRAESTRUCTURA ───
        SentryModule.forRoot(),
        LoggerModule.forRoot(buildPinoOptions()),
        ThrottlerModule.forRoot([{name: 'default', ttl: 60_000, limit: 120}]),
        ScheduleModule.forRoot(),
        PrismaModule,
        StorageModule,
        RevalidationModule,
        MailModule,
        AuditLogModule,
        HealthModule,
        LogArchiveModule,

        // ─── NEGOCIO ───
        AuthModule,
        UserModule,
        CategoryModule,
        ProductModule,
        SearchModule,
        SectionModule,
        WhatsAppOrderModule,
        SettingModule,
        ConsentModule,
        DashboardModule,
    ],
    providers: [
        // Orden de los guards: autenticación → rate limit → rol
        {provide: APP_GUARD,       useClass: JwtAuthGuard},
        {provide: APP_GUARD,       useClass: ThrottlerBehindProxyGuard},
        {provide: APP_GUARD,       useClass: RolesGuard},
        {provide: APP_INTERCEPTOR, useClass: TimeoutInterceptor},
        // Nest evalúa los filtros en orden inverso: el catch-all va primero para quedar de último
        {provide: APP_FILTER,      useClass: GlobalExceptionFilter},
        {provide: APP_FILTER,      useClass: HttpExceptionFilter},
        {provide: APP_FILTER,      useClass: PrismaClientExceptionFilter},
        {provide: APP_FILTER,      useClass: MulterExceptionFilter},
    ],
})
export class AppModule {}
