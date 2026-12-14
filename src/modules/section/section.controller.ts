import {Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {Public} from '../auth/decorators/public.decorator.js';
import {Roles} from '../auth/decorators/roles.decorator.js';
import {CurrentUser} from '../auth/decorators/current-user.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {SectionService} from './section.service.js';
import {CreateSectionDto} from './dto/create-section.dto.js';
import {UpdateSectionDto} from './dto/update-section.dto.js';
import {ReorderSectionsDto} from './dto/reorder-sections.dto.js';
import {RulePreviewDto} from './dto/rule-preview.dto.js';
import {UserRole} from '../user/entities/user.entity.js';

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
    @Get('admin/section/rule-preview')
    @ApiOperation({summary: 'Productos que hoy cumplen una regla automática'})
    @ApiErrorCodes(ErrorCode.VAL_001)
    async previewRule(@Query() dto: RulePreviewDto)
    {
        return this.sectionService.previewRule(dto);
    }

    // Antes de 'admin/section/:id' para que "order" no se lea como un id
    @Roles(UserRole.EDITOR)
    @Patch('admin/section/order')
    @ApiOperation({summary: 'Cambiar el orden del inicio (todas las secciones, en orden)'})
    @ApiErrorCodes(ErrorCode.SECT_003, ErrorCode.VAL_001)
    async reorder(@Body() dto: ReorderSectionsDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.sectionService.reorder(dto, actorUserId);
    }

    @Roles(UserRole.EDITOR)
    @Post('admin/section')
    @ApiOperation({summary: 'Crear una sección del inicio'})
    @ApiErrorCodes(ErrorCode.SECT_002, ErrorCode.DATA_003, ErrorCode.VAL_001)
    async create(@Body() dto: CreateSectionDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.sectionService.create(dto, actorUserId);
    }

    @Roles(UserRole.EDITOR)
    @Patch('admin/section/:id')
    @ApiOperation({summary: 'Editar una sección (productIds reemplaza la lista y su orden)'})
    @ApiErrorCodes(ErrorCode.SECT_001, ErrorCode.SECT_002, ErrorCode.DATA_003, ErrorCode.VAL_001)
    async update(@Param('id', ParseUUIDPipe) sectionId: string, @Body() dto: UpdateSectionDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.sectionService.update(sectionId, dto, actorUserId);
    }

    @Roles(UserRole.EDITOR)
    @Delete('admin/section/:id')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Eliminar una sección'})
    @ApiErrorCodes(ErrorCode.SECT_001, ErrorCode.SECT_002)
    async remove(@Param('id', ParseUUIDPipe) sectionId: string, @CurrentUser('userId') actorUserId: string)
    {
        return this.sectionService.remove(sectionId, actorUserId);
    }
}
