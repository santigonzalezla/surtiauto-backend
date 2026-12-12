import {Injectable, Logger} from '@nestjs/common';
import {Prisma} from '../../../generated/prisma/client.js';
import {PrismaService} from '../prisma/prisma.service.js';

// Registro de las acciones del panel (quién cambió qué). Se archiva en R2 a los 14 días.
// Nunca hace fallar la operación principal: si el registro falla, solo queda en el log.
@Injectable()
export class AuditLogService
{
    private readonly logger = new Logger(AuditLogService.name);

    constructor(private readonly prisma: PrismaService) {}

    async record(userId: string, action: string, entityName: string, entityId?: string, metadata?: Prisma.InputJsonValue): Promise<void>
    {
        try
        {
            await this.prisma.auditLog.create({data: {userId, action, entityName, entityId, metadata}});
        }
        catch (error)
        {
            this.logger.error(`record → failed action=${action} entityId=${entityId}`, error as Error);
        }
    }
}
