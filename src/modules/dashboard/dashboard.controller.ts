import {Controller, Get, Query} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {DashboardService} from './dashboard.service.js';
import {Roles} from '../auth/decorators/roles.decorator.js';
import {UserRole} from '../user/entities/user.entity.js';
import {ActivityFiltersDto} from './dto/activity-filters.dto.js';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController
{
    constructor(private readonly dashboardService: DashboardService) {}

    @Get('summary')
    @Roles(UserRole.EDITOR)
    @ApiOperation({summary: 'Resumen del panel: catálogo, stock, pedidos y búsquedas sin resultado'})
    async summary()
    {
        return this.dashboardService.summary();
    }

    @Get('activity')
    @Roles(UserRole.EDITOR)
    @ApiOperation({summary: 'Pedidos por WhatsApp en un rango: por día, más pedidos, recientes y comparación con el periodo anterior'})
    async activity(@Query() filters: ActivityFiltersDto)
    {
        return this.dashboardService.activity(filters.days);
    }
}
