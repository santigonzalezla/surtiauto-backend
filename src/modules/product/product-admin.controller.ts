import {Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFile, UseInterceptors} from '@nestjs/common';
import {ApiConsumes, ApiOperation, ApiTags} from '@nestjs/swagger';
import {Roles} from '../auth/decorators/roles.decorator.js';
import {CurrentUser} from '../auth/decorators/current-user.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {buildUploadInterceptor} from '../../utils/storage/upload.interceptor.js';
import {ProductQueryService} from './product-query.service.js';
import {ProductAdminService} from './product-admin.service.js';
import {ProductImageService} from './product-image.service.js';
import {CreateProductDto} from './dto/create-product.dto.js';
import {UpdateProductDto} from './dto/update-product.dto.js';
import {AdminProductFiltersDto} from './dto/product-filters.dto.js';
import {UploadImageDto} from './dto/upload-image.dto.js';
import {ReorderImagesDto} from './dto/reorder-images.dto.js';
import {UserRole} from '../user/entities/user.entity.js';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

@ApiTags('Product (panel)')
@Roles(UserRole.EDITOR)
@Controller('admin/product')
export class ProductAdminController
{
    constructor(
        private readonly productQueryService: ProductQueryService,
        private readonly productAdminService: ProductAdminService,
        private readonly productImageService: ProductImageService,
    ) {}

    // ─── PRODUCTO ───

    @Get()
    @ApiOperation({summary: 'Productos del panel en cualquier estado, con búsqueda por nombre, SKU o referencia'})
    async findAll(@Query() filters: AdminProductFiltersDto)
    {
        return this.productQueryService.findAdmin(filters);
    }

    @Get('summary')
    @ApiOperation({summary: 'Conteos del panel: total, publicados, borradores, archivados, sin stock y papelera'})
    async summary()
    {
        return this.productQueryService.summarizeAdmin();
    }

    @Get(':id')
    @ApiOperation({summary: 'Producto completo para editar (con los atributos de su categoría)'})
    @ApiErrorCodes(ErrorCode.PROD_001)
    async findOne(@Param('id', ParseUUIDPipe) productId: string)
    {
        return this.productQueryService.findOneAdmin(productId);
    }

    @Post()
    @ApiOperation({summary: 'Crear un producto'})
    @ApiErrorCodes(ErrorCode.CAT_001, ErrorCode.TIER_001, ErrorCode.PROD_002, ErrorCode.PROD_003, ErrorCode.ATTR_001, ErrorCode.ATTR_002, ErrorCode.ATTR_003, ErrorCode.PROD_004, ErrorCode.VAL_001)
    async create(@Body() dto: CreateProductDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.productAdminService.create(dto, actorUserId);
    }

    @Patch(':id')
    @ApiOperation({summary: 'Editar un producto (si cambia el nombre, la URL vieja redirige con 301)'})
    @ApiErrorCodes(ErrorCode.PROD_001, ErrorCode.CAT_001, ErrorCode.TIER_001, ErrorCode.PROD_002, ErrorCode.PROD_003, ErrorCode.PROD_004, ErrorCode.ATTR_001, ErrorCode.ATTR_002, ErrorCode.ATTR_003, ErrorCode.VAL_001)
    async update(@Param('id', ParseUUIDPipe) productId: string, @Body() dto: UpdateProductDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.productAdminService.update(productId, dto, actorUserId);
    }

    @Delete(':id')
    @Roles(UserRole.ADMIN)
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Enviar un producto a la papelera'})
    @ApiErrorCodes(ErrorCode.PROD_001)
    async moveToTrash(@Param('id', ParseUUIDPipe) productId: string, @CurrentUser('userId') actorUserId: string)
    {
        return this.productAdminService.moveToTrash(productId, actorUserId);
    }

    @Post(':id/restore')
    @Roles(UserRole.ADMIN)
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Restaurar un producto de la papelera (vuelve como borrador)'})
    @ApiErrorCodes(ErrorCode.PROD_001)
    async restore(@Param('id', ParseUUIDPipe) productId: string, @CurrentUser('userId') actorUserId: string)
    {
        return this.productAdminService.restore(productId, actorUserId);
    }

    // ─── IMÁGENES ───

    @Post(':id/image')
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(buildUploadInterceptor(MAX_IMAGE_BYTES))
    @ApiOperation({summary: 'Subir una imagen (se convierte a WebP sin metadatos)'})
    @ApiErrorCodes(ErrorCode.PROD_001, ErrorCode.FILE_001, ErrorCode.FILE_002, ErrorCode.FILE_003, ErrorCode.VAL_001)
    async addImage(@Param('id', ParseUUIDPipe) productId: string, @UploadedFile() file: Express.Multer.File | undefined, @Body() dto: UploadImageDto)
    {
        return this.productImageService.add(productId, file, dto.alt);
    }

    @Patch(':id/image/order')
    @ApiOperation({summary: 'Reordenar las imágenes (la primera es la principal)'})
    @ApiErrorCodes(ErrorCode.VAL_001)
    async reorderImages(@Param('id', ParseUUIDPipe) productId: string, @Body() dto: ReorderImagesDto)
    {
        return this.productImageService.reorder(productId, dto.imageIds);
    }

    @Delete(':id/image/:imageId')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Eliminar una imagen'})
    @ApiErrorCodes(ErrorCode.DATA_001, ErrorCode.PROD_002)
    async removeImage(@Param('id', ParseUUIDPipe) productId: string, @Param('imageId', ParseUUIDPipe) imageId: string)
    {
        return this.productImageService.remove(productId, imageId);
    }
}
