import {Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {UserRole} from '../../../generated/prisma/client.js';
import {CategoryService} from './category.service.js';
import {CreateCategoryDto} from './dto/create-category.dto.js';
import {UpdateCategoryDto} from './dto/update-category.dto.js';
import {Public} from '../auth/decorators/public.decorator.js';
import {Roles} from '../auth/decorators/roles.decorator.js';
import {CurrentUser} from '../auth/decorators/current-user.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';

@ApiTags('Category')
@Controller('category')
export class CategoryController
{
    constructor(private readonly categoryService: CategoryService) {}

    // ─── TIENDA ───

    @Public()
    @Get()
    @ApiOperation({summary: 'Categorías activas con su número de productos publicados'})
    async findPublic()
    {
        return this.categoryService.findPublic();
    }

    // ─── PANEL ───  (las rutas fijas van antes de :slug)

    @Get('admin')
    @Roles(UserRole.EDITOR)
    @ApiOperation({summary: 'Todas las categorías del panel, con conteo de productos'})
    async findAll()
    {
        return this.categoryService.findAll();
    }

    @Public()
    @Get(':slug')
    @ApiOperation({summary: 'Una categoría activa por su slug'})
    @ApiErrorCodes(ErrorCode.CAT_001)
    async findBySlug(@Param('slug') slug: string)
    {
        return this.categoryService.findBySlug(slug);
    }

    @Post()
    @Roles(UserRole.EDITOR)
    @ApiOperation({summary: 'Crear una categoría'})
    @ApiErrorCodes(ErrorCode.DATA_002, ErrorCode.VAL_001)
    async create(@Body() dto: CreateCategoryDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.categoryService.create(dto, actorUserId);
    }

    @Patch(':id')
    @Roles(UserRole.EDITOR)
    @ApiOperation({summary: 'Editar una categoría (el slug no cambia)'})
    @ApiErrorCodes(ErrorCode.CAT_001, ErrorCode.VAL_001)
    async update(@Param('id', ParseUUIDPipe) categoryId: string, @Body() dto: UpdateCategoryDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.categoryService.update(categoryId, dto, actorUserId);
    }

    @Delete(':id')
    @Roles(UserRole.ADMIN)
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Eliminar una categoría sin productos'})
    @ApiErrorCodes(ErrorCode.CAT_001, ErrorCode.DATA_003)
    async remove(@Param('id', ParseUUIDPipe) categoryId: string, @CurrentUser('userId') actorUserId: string)
    {
        return this.categoryService.remove(categoryId, actorUserId);
    }
}
