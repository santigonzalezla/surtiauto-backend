import {Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {UserRole} from '../../../generated/prisma/client.js';
import {CategoryAttributeService} from './category-attribute.service.js';
import {CreateCategoryAttributeDto} from './dto/create-category-attribute.dto.js';
import {UpdateCategoryAttributeDto} from './dto/update-category-attribute.dto.js';
import {Public} from '../auth/decorators/public.decorator.js';
import {Roles} from '../auth/decorators/roles.decorator.js';
import {CurrentUser} from '../auth/decorators/current-user.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';

@ApiTags('Category attribute')
@Controller('category')
export class CategoryAttributeController
{
    constructor(private readonly categoryAttributeService: CategoryAttributeService) {}

    @Public()
    @Get(':slug/filters')
    @ApiOperation({summary: 'Filtros de la categoría en la tienda (atributos filtrables con sus valores)'})
    async findPublicFilters(@Param('slug') categorySlug: string)
    {
        return this.categoryAttributeService.findPublicFilters(categorySlug);
    }

    @Get(':categoryId/attribute')
    @Roles(UserRole.EDITOR)
    @ApiOperation({summary: 'Atributos definidos para una categoría'})
    @ApiErrorCodes(ErrorCode.CAT_001)
    async findByCategory(@Param('categoryId', ParseUUIDPipe) categoryId: string)
    {
        return this.categoryAttributeService.findByCategory(categoryId);
    }

    @Post(':categoryId/attribute')
    @Roles(UserRole.EDITOR)
    @ApiOperation({summary: 'Agregar un atributo a la categoría (lo heredan todos sus productos)'})
    @ApiErrorCodes(ErrorCode.CAT_001, ErrorCode.DATA_002, ErrorCode.VAL_001)
    async create(@Param('categoryId', ParseUUIDPipe) categoryId: string, @Body() dto: CreateCategoryAttributeDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.categoryAttributeService.create(categoryId, dto, actorUserId);
    }

    @Patch(':categoryId/attribute/:attributeId')
    @Roles(UserRole.EDITOR)
    @ApiOperation({summary: 'Editar un atributo (el tipo no cambia)'})
    @ApiErrorCodes(ErrorCode.ATTR_004, ErrorCode.VAL_001)
    async update(
        @Param('categoryId', ParseUUIDPipe) categoryId: string,
        @Param('attributeId', ParseUUIDPipe) attributeId: string,
        @Body() dto: UpdateCategoryAttributeDto,
        @CurrentUser('userId') actorUserId: string,
    )
    {
        return this.categoryAttributeService.update(categoryId, attributeId, dto, actorUserId);
    }

    @Delete(':categoryId/attribute/:attributeId')
    @Roles(UserRole.ADMIN)
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Eliminar un atributo y sus valores en todos los productos'})
    @ApiErrorCodes(ErrorCode.ATTR_004)
    async remove(@Param('categoryId', ParseUUIDPipe) categoryId: string, @Param('attributeId', ParseUUIDPipe) attributeId: string, @CurrentUser('userId') actorUserId: string)
    {
        return this.categoryAttributeService.remove(categoryId, attributeId, actorUserId);
    }
}
