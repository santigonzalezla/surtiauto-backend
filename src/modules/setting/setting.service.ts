import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {RevalidationService} from '../../utils/revalidation/revalidation.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {SETTING_KEYS, type SettingKey} from './setting-keys.js';
import {buildDefaultWhatsAppSettings} from './setting-defaults.js';
import {validateSettingValue} from './setting-value.util.js';
import type {InputJsonValue} from '../prisma/prisma.types.js';
import type {SettingEntity} from './entities/setting.entity.js';
import type {PublicSettings} from '../../interfaces/PublicSettings.js';
import type {WhatsAppSettings} from '../../interfaces/WhatsAppSettings.js';

@Injectable()
export class SettingService
{
    private readonly logger = new Logger(SettingService.name);

    constructor(
        private readonly prisma:              PrismaService,
        private readonly auditLogService:     AuditLogService,
        private readonly revalidationService: RevalidationService,
    ) {}

    // Devuelve {storeInfo: {...}, socialLinks: {...}}; las claves sin guardar no aparecen,
    // salvo whatsapp, que siempre viene completo (con los valores por defecto) porque la tienda lo necesita
    async findAll(): Promise<PublicSettings>
    {
        try
        {
            const settings       = await this.prisma.setting.findMany({where: {key: {in: [...SETTING_KEYS]}}});
            const storedSettings = Object.fromEntries(settings.map(setting => [setting.key, setting.value])) as PublicSettings;
            return {...storedSettings, whatsapp: this.withWhatsAppDefaults(storedSettings.whatsapp)};
        }
        catch (error)
        {
            this.logger.error('findAll → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async update(key: string, value: Record<string, unknown>, actorUserId: string): Promise<Pick<SettingEntity, 'key' | 'value'>>
    {
        try
        {
            if (!this.isSettingKey(key)) throw new BusinessException(ErrorCode.DATA_001);

            const jsonValue = await validateSettingValue(key, value) as InputJsonValue;
            const setting   = await this.prisma.setting.upsert({
                where:  {key},
                create: {key, value: jsonValue},
                update: {value: jsonValue},
            });

            await this.auditLogService.record(actorUserId, 'setting.update', 'Setting', key);
            this.revalidationService.revalidate(['settings']);
            this.logger.log(`update → success key=${key}`);
            return {key: setting.key, value: setting.value};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`update → failed key=${key}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Número y plantillas con los que se arma el pedido (WhatsAppOrderService)
    async findWhatsAppSettings(): Promise<WhatsAppSettings>
    {
        const storedSetting = await this.prisma.setting.findUnique({where: {key: 'whatsapp'}, select: {value: true}});
        return this.withWhatsAppDefaults(storedSetting?.value);
    }

    // ─── HELPERS ─────────────────────────────────────────────────────────────────

    // Lo guardado ya pasó la validación completa; los valores por defecto cubren un entorno sin configurar
    private withWhatsAppDefaults(storedValue: unknown): WhatsAppSettings
    {
        const isStored = Boolean(storedValue) && typeof storedValue === 'object';
        return isStored ? {...buildDefaultWhatsAppSettings(), ...(storedValue as Partial<WhatsAppSettings>)} : buildDefaultWhatsAppSettings();
    }

    private isSettingKey(key: string): key is SettingKey
    {
        return (SETTING_KEYS as readonly string[]).includes(key);
    }
}
