import {Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {Throttle} from '@nestjs/throttler';
import {UserRole} from '../../../generated/prisma/client.js';
import {Public} from '../auth/decorators/public.decorator.js';
import {Roles} from '../auth/decorators/roles.decorator.js';
import {CurrentUser} from '../auth/decorators/current-user.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {WhatsAppOrderService} from './whatsapp-order.service.js';
import {QuoteOrderDto} from './dto/order-item.dto.js';
import {CreateWhatsAppOrderDto} from './dto/create-whatsapp-order.dto.js';
import {WhatsAppOrderFiltersDto} from './dto/whatsapp-order-filters.dto.js';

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
