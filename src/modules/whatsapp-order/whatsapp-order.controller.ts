import {Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {Throttle} from '@nestjs/throttler';
import {Public} from '../auth/decorators/public.decorator.js';
import {Roles} from '../auth/decorators/roles.decorator.js';
import {CurrentUser} from '../auth/decorators/current-user.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {WhatsAppOrderService} from './whatsapp-order.service.js';
import {QuoteOrderDto} from './dto/order-item.dto.js';
import {CreateWhatsAppOrderDto} from './dto/create-whatsapp-order.dto.js';
import {WhatsAppOrderFiltersDto} from './dto/whatsapp-order-filters.dto.js';
import {UserRole} from '../user/entities/user.entity.js';

const CART_ERROR_CODES = [ErrorCode.PROD_001, ErrorCode.CART_001, ErrorCode.STOCK_001, ErrorCode.STOCK_002, ErrorCode.VAL_001] as const;

@ApiTags('WhatsApp order')
@Controller()
export class WhatsAppOrderController
{
    constructor(private readonly whatsAppOrderService: WhatsAppOrderService) {}

    // ─── TIENDA ───

    @Public()
    @Post('whatsapp-order/quote')
    @HttpCode(HttpStatus.OK)
    @Throttle({default: {limit: 60, ttl: 60_000}})
    @ApiOperation({summary: 'Calcular el carrito con las escalas vigentes y validar el stock'})
    @ApiErrorCodes(...CART_ERROR_CODES)
    async quote(@Body() dto: QuoteOrderDto)
    {
        return this.whatsAppOrderService.quote(dto);
    }

    @Public()
    @Post('whatsapp-order')
    @Throttle({default: {limit: 5, ttl: 60_000}})
    @ApiOperation({summary: 'Registrar el pedido y obtener el enlace de WhatsApp con el mensaje'})
    @ApiErrorCodes(...CART_ERROR_CODES, ErrorCode.RATE_001)
    async create(@Body() dto: CreateWhatsAppOrderDto)
    {
        return this.whatsAppOrderService.create(dto);
    }

    // ─── PANEL ───

    @Roles(UserRole.EDITOR)
    @Get('admin/whatsapp-order')
    @ApiOperation({summary: 'Pedidos recibidos por WhatsApp'})
    async findAll(@Query() filters: WhatsAppOrderFiltersDto)
    {
        return this.whatsAppOrderService.findAll(filters);
    }

    @Roles(UserRole.EDITOR)
    @Get('admin/whatsapp-order/summary')
    @ApiOperation({summary: 'Conteos por estado para las pestañas del panel'})
    async summary()
    {
        return this.whatsAppOrderService.summary();
    }

    @Roles(UserRole.EDITOR)
    @Throttle({default: {limit: 10, ttl: 60_000}})
    @Get('admin/whatsapp-order/export')
    @ApiOperation({summary: 'CSV de los pedidos (separador ";", con BOM para Excel)'})
    async exportCsv(@Query() filters: WhatsAppOrderFiltersDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.whatsAppOrderService.exportCsv(filters, actorUserId);
    }

    @Roles(UserRole.EDITOR)
    @Get('admin/whatsapp-order/:id')
    @ApiOperation({summary: 'Detalle de un pedido'})
    @ApiErrorCodes(ErrorCode.ORDER_001)
    async findOne(@Param('id', ParseUUIDPipe) orderId: string)
    {
        return this.whatsAppOrderService.findOne(orderId);
    }

    @Roles(UserRole.EDITOR)
    @Patch('admin/whatsapp-order/:id/confirm')
    @ApiOperation({summary: 'Confirmar la venta: descuenta stock y la reporta a GA4'})
    @ApiErrorCodes(ErrorCode.ORDER_001, ErrorCode.ORDER_002, ErrorCode.STOCK_001)
    async confirm(@Param('id', ParseUUIDPipe) orderId: string, @CurrentUser('userId') actorUserId: string)
    {
        return this.whatsAppOrderService.confirm(orderId, actorUserId);
    }

    @Roles(UserRole.EDITOR)
    @Patch('admin/whatsapp-order/:id/cancel')
    @ApiOperation({summary: 'Cancelar un pedido que no se concretó'})
    @ApiErrorCodes(ErrorCode.ORDER_001, ErrorCode.ORDER_002)
    async cancel(@Param('id', ParseUUIDPipe) orderId: string, @CurrentUser('userId') actorUserId: string)
    {
        return this.whatsAppOrderService.cancel(orderId, actorUserId);
    }
}
