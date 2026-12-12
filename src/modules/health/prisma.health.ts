import {Injectable} from '@nestjs/common';
import {HealthIndicatorService} from '@nestjs/terminus';
import {PrismaService} from '../prisma/prisma.service.js';

const DATABASE_TIMEOUT_MS = 1_500;

// Prisma 7 con adapter-pg no tiene indicador oficial: se hace un SELECT 1 con timeout
@Injectable()
export class PrismaHealthIndicator
{
    constructor(
        private readonly prisma:                 PrismaService,
        private readonly healthIndicatorService: HealthIndicatorService,
    ) {}

    async isHealthy(key: string)
    {
        const indicator = this.healthIndicatorService.check(key);
        try
        {
            await Promise.race([
                this.prisma.$queryRaw`SELECT 1`,
                new Promise((_resolve, reject) => setTimeout(() => reject(new Error('timeout')), DATABASE_TIMEOUT_MS)),
            ]);
            return indicator.up();
        }
        catch (error)
        {
            return indicator.down({message: error instanceof Error ? error.message : 'sin respuesta'});
        }
    }
}
