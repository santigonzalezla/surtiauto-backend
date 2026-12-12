import {Body, Controller, Get, Param, Patch} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {UserRole} from '../../../generated/prisma/client.js';
import {Public} from '../auth/decorators/public.decorator.js';
import {Roles} from '../auth/decorators/roles.decorator.js';
import {CurrentUser} from '../auth/decorators/current-user.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {SettingService} from './setting.service.js';
import {UpdateSettingDto} from './dto/update-setting.dto.js';

@ApiTags('Setting')
@Controller('setting')
export class SettingController
{
    constructor(private readonly settingService: SettingService) {}

    @Public()
    @Get()
    @ApiOperation({summary: 'Configuración pública de la tienda (datos, redes, avisos)'})
    async findAll()
    {
        return this.settingService.findAll();
    }

    @Roles(UserRole.ADMIN)
    @Patch(':key')
    @ApiOperation({summary: 'Guardar una configuración'})
    @ApiErrorCodes(ErrorCode.DATA_001, ErrorCode.VAL_001)
    async update(@Param('key') key: string, @Body() dto: UpdateSettingDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.settingService.update(key, dto.value, actorUserId);
    }
}
