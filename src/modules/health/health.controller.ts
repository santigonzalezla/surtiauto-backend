import {Controller, Get} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {SkipThrottle} from '@nestjs/throttler';
import {HealthCheck, HealthCheckService, MemoryHealthIndicator} from '@nestjs/terminus';
import {Public} from '../auth/decorators/public.decorator.js';
import {PrismaHealthIndicator} from './prisma.health.js';

const MAX_HEAP_BYTES = 400 * 1024 * 1024;

// live: el proceso responde (Railway lo reinicia si falla).
// ready: además llega a Postgres (Railway y Uptime Kuma apuntan aquí).
@ApiTags('Health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController
{
    constructor(
        private readonly healthCheckService:    HealthCheckService,
        private readonly memoryHealthIndicator: MemoryHealthIndicator,
        private readonly prismaHealthIndicator: PrismaHealthIndicator,
    ) {}

    @Get('live')
    @HealthCheck()
    @ApiOperation({summary: 'El proceso está vivo'})
    live()
    {
        return this.healthCheckService.check([() => this.memoryHealthIndicator.checkHeap('memory', MAX_HEAP_BYTES)]);
    }

    @Get('ready')
    @HealthCheck()
    @ApiOperation({summary: 'La API puede atender: responde 503 si la base de datos no contesta'})
    ready()
    {
        return this.healthCheckService.check([() => this.prismaHealthIndicator.isHealthy('database')]);
    }
}
