import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {RevalidationService} from '../../utils/revalidation/revalidation.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {SETTING_KEYS, type SettingKey} from './setting-keys.js';
import type {InputJsonValue} from '../prisma/prisma.types.js';
import type {SettingEntity} from './entities/setting.entity.js';
import type {PublicSettings} from '../../interfaces/PublicSettings.js';

@Injectable()
export class SettingService
{
    private readonly logger = new Logger(SettingService.name);

    constructor(
        private readonly prisma:              PrismaService,
        private readonly auditLogService:     AuditLogService,
        private readonly revalidationService: RevalidationService,
    ) {}

    // Devuelve {storeInfo: {...}, socialLinks: {...}}; las claves sin guardar no aparecen
    async findAll(): Promise<PublicSettings>
    {
        try
        {
            const settings = await this.prisma.setting.findMany({where: {key: {in: [...SETTING_KEYS]}}});
            return Object.fromEntries(settings.map(setting => [setting.key, setting.value]));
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

            const jsonValue = value as InputJsonValue;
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

    private isSettingKey(key: string): key is SettingKey
    {
        return (SETTING_KEYS as readonly string[]).includes(key);
    }
}
