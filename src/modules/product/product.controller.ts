import {Controller, Get, Param, Query} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {Public} from '../auth/decorators/public.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {ProductQueryService} from './product-query.service.js';
import {ProductFacetsService} from './product-facets.service.js';
import {ProductFiltersDto} from './dto/product-filters.dto.js';

// Catálogo público. Las rutas fijas van antes de :slug.
@ApiTags('Product')
@Public()
@Controller('product')
export class ProductController
{
    constructor(
        private readonly productQueryService:  ProductQueryService,
        private readonly productFacetsService: ProductFacetsService,
    ) {}

    @Get()
    @ApiOperation({summary: 'Productos publicados con filtros (categoría, marca, vehículo, atributos) y paginación'})
    async findPublic(@Query() filters: ProductFiltersDto)
    {
        return this.productQueryService.findPublic(filters);
    }

    @Get('facets')
    @ApiOperation({summary: 'Opciones de cada filtro con su conteo (categorías, marcas, atributos, precio, stock y volumen)'})
    async findFacets(@Query() filters: ProductFiltersDto)
    {
        return this.productFacetsService.findFacets(filters);
    }

    @Get('featured')
    @ApiOperation({summary: 'Productos destacados del inicio'})
    async findFeatured()
    {
        return this.productQueryService.findFeatured();
    }

    @Get('top-ordered')
    @ApiOperation({summary: 'Lo más pedido por WhatsApp en los últimos 90 días (se completa con destacados)'})
    async findTopOrdered()
    {
        return this.productQueryService.findTopOrdered();
    }

    @Get('sitemap')
    @ApiOperation({summary: 'Slugs y fechas de los productos publicados (sitemap.xml)'})
    async findSitemapEntries()
    {
        return this.productQueryService.findSitemapEntries();
    }

    @Get('count')
    @ApiOperation({summary: 'Cantidad de productos publicados (divide el sitemap en partes)'})
    async countPublished()
    {
        return this.productQueryService.countPublished();
    }

    @Get('feed')
    @ApiOperation({summary: 'Datos para los feeds de Google Merchant, Meta y OpenAI'})
    async findFeedItems()
    {
        return this.productQueryService.findFeedItems();
    }

    @Get('slug-redirect/:oldSlug')
    @ApiOperation({summary: 'Slug actual de un producto renombrado (para responder 301)'})
    @ApiErrorCodes(ErrorCode.PROD_001)
    async findSlugRedirect(@Param('oldSlug') oldSlug: string)
    {
        return this.productQueryService.findSlugRedirect(oldSlug);
    }

    @Get(':slug')
    @ApiOperation({summary: 'Ficha de un producto publicado'})
    @ApiErrorCodes(ErrorCode.PROD_001)
    async findBySlug(@Param('slug') slug: string)
    {
        return this.productQueryService.findBySlug(slug);
    }
}
