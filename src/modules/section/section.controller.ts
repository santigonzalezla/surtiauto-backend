import {Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {UserRole} from '../../../generated/prisma/client.js';
import {Public} from '../auth/decorators/public.decorator.js';
import {Roles} from '../auth/decorators/roles.decorator.js';
import {CurrentUser} from '../auth/decorators/current-user.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {SectionService} from './section.service.js';
import {CreateSectionDto} from './dto/create-section.dto.js';
import {UpdateSectionDto} from './dto/update-section.dto.js';

@ApiTags('Section')
@Controller()
export class SectionController
{
    constructor(private readonly sectionService: SectionService) {}

    @Public()
    @Get('section')
    @ApiOperation({summary: 'Secciones visibles del inicio con sus productos'})
    async findPublic()
    {
        return this.sectionService.findPublic();
    }

    @Roles(UserRole.EDITOR)
    @Get('admin/section')
    @ApiOperation({summary: 'Todas las secciones del panel'})
    async findAll()
    {
        return this.sectionService.findAll();
    }

    @Roles(UserRole.EDITOR)
    @Post('admin/section')
    @ApiOperation({summary: 'Crear una sección del inicio'})
    @ApiErrorCodes(ErrorCode.DATA_003, ErrorCode.VAL_001)
    async create(@Body() dto: CreateSectionDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.sectionService.create(dto, actorUserId);
    }

    @Roles(UserRole.EDITOR)
    @Patch('admin/section/:id')
    @ApiOperation({summary: 'Editar una sección (productIds reemplaza la lista y su orden)'})
    @ApiErrorCodes(ErrorCode.SECT_001, ErrorCode.DATA_003, ErrorCode.VAL_001)
    async update(@Param('id', ParseUUIDPipe) sectionId: string, @Body() dto: UpdateSectionDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.sectionService.update(sectionId, dto, actorUserId);
    }

    @Roles(UserRole.EDITOR)
    @Delete('admin/section/:id')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Eliminar una sección'})
    @ApiErrorCodes(ErrorCode.SECT_001)
    async remove(@Param('id', ParseUUIDPipe) sectionId: string, @CurrentUser('userId') actorUserId: string)
    {
        return this.sectionService.remove(sectionId, actorUserId);
    }
}
