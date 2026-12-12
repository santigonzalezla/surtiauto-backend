import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {RevalidationService} from '../../utils/revalidation/revalidation.service.js';
import {Ga4MeasurementService} from '../../utils/analytics/ga4-measurement.service.js';
import {environmentVariables} from '../../config/index.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import type {Paginated} from '../../interfaces/Paginated.js';
import {OrderPricingService} from './order-pricing.service.js';
import {buildOrderMessage, buildWhatsAppUrl} from './whatsapp-message.util.js';
import {CreateWhatsAppOrderDto} from './dto/create-whatsapp-order.dto.js';
import {WhatsAppOrderFiltersDto} from './dto/whatsapp-order-filters.dto.js';
import {WhatsAppOrderStatus, type WhatsAppOrderSummaryEntity} from './entities/whatsapp-order.entity.js';
import type {CreatedOrder, OrderQuote} from '../../interfaces/OrderQuote.js';

const ORDER_LIST_INCLUDE = {items: {select: {productId: true, productName: true, sku: true, quantity: true, unitPrice: true, lineTotal: true}}} as const;

// Pedido por WhatsApp: se guarda un registro (con snapshot de precios) y se abre el chat con el mensaje.
// La venta se cierra en WhatsApp; el equipo la confirma en el panel y ahí baja el stock.
@Injectable()
export class WhatsAppOrderService
{
    private readonly logger = new Logger(WhatsAppOrderService.name);

    constructor(
        private readonly prisma:                PrismaService,
        private readonly orderPricingService:   OrderPricingService,
        private readonly ga4MeasurementService: Ga4MeasurementService,
        private readonly auditLogService:       AuditLogService,
        private readonly revalidationService:   RevalidationService,
    ) {}

    // ─── TIENDA ──────────────────────────────────────────────────────────────────

    async quote(dto: {items: CreateWhatsAppOrderDto['items']}): Promise<OrderQuote>
    {
        try
        {
            return await this.orderPricingService.quote(dto.items);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error('quote → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async create(dto: CreateWhatsAppOrderDto): Promise<CreatedOrder>
    {
        try
        {
            const orderQuote = await this.orderPricingService.quote(dto.items);

            const order = await this.prisma.whatsAppOrder.create({
                data: {
                    customerName: dto.customerName,
                    customerNote: dto.customerNote,
                    gaClientId:   dto.gaClientId,
                    total:        orderQuote.total,
                    itemCount:    orderQuote.itemCount,
                    items:        {
                        create: orderQuote.lines.map(quotedLine => ({
                            productId:   quotedLine.productId,
                            productName: quotedLine.productName,
                            sku:         quotedLine.sku,
                            quantity:    quotedLine.quantity,
                            unitPrice:   quotedLine.unitPrice,
                            lineTotal:   quotedLine.lineTotal,
                        })),
                    },
                },
                select: {id: true, numId: true},
            });

            const message = buildOrderMessage(order.numId, orderQuote.lines, orderQuote.total, dto.customerNote);
            this.logger.log(`create → success id=${order.id} total=${orderQuote.total}`);
            return {orderNumber: order.numId, total: orderQuote.total, whatsappUrl: buildWhatsAppUrl(environmentVariables.whatsappNumber, message)};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error('create → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── PANEL ───────────────────────────────────────────────────────────────────

    async findAll(filters: WhatsAppOrderFiltersDto): Promise<Paginated<WhatsAppOrderSummaryEntity>>
    {
        try
        {
            const page  = filters.page ?? 1;
            const limit = filters.limit ?? 30;
            const where = filters.status ? {status: filters.status} : {};

            const [orders, total] = await this.prisma.$transaction([
                this.prisma.whatsAppOrder.findMany({where, orderBy: {createdAt: 'desc'}, skip: (page - 1) * limit, take: limit, include: ORDER_LIST_INCLUDE}),
                this.prisma.whatsAppOrder.count({where}),
            ]);

            const data = orders.map(({gaClientId: _gaClientId, ...order}) => ({
                ...order,
                total: Number(order.total),
                items: order.items.map(orderItem => ({...orderItem, unitPrice: Number(orderItem.unitPrice), lineTotal: Number(orderItem.lineTotal)})),
            }));
            return {data, total, page, limit};
        }
        catch (error)
        {
            this.logger.error('findAll → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Venta cerrada: descuenta el stock (sin dejarlo negativo) y envía purchase a GA4
    async confirm(orderId: string, actorUserId: string): Promise<{message: string}>
    {
        try
        {
            const order = await this.findPendingOrder(orderId);

            await this.prisma.$transaction(async transaction =>
            {
                for (const orderItem of order.items)
                {
                    const stockUpdate = await transaction.product.updateMany({
                        where: {id: orderItem.productId, stock: {gte: orderItem.quantity}},
                        data:  {stock: {decrement: orderItem.quantity}},
                    });

                    if (stockUpdate.count === 0)
                    {
                        const product = await transaction.product.findUnique({where: {id: orderItem.productId}, select: {stock: true}});
                        throw new BusinessException(ErrorCode.STOCK_001, {available: product?.stock ?? 0, productId: orderItem.productId});
                    }
                }

                await transaction.whatsAppOrder.update({where: {id: orderId}, data: {status: WhatsAppOrderStatus.CONFIRMED, confirmedAt: new Date()}});
            });

            if (order.gaClientId)
                void this.ga4MeasurementService.sendPurchase({
                    clientId:      order.gaClientId,
                    transactionId: `WA-${order.numId}`,
                    value:         Number(order.total),
                    items:         order.items.map(orderItem => ({itemId: orderItem.sku, itemName: orderItem.productName, price: Number(orderItem.unitPrice), quantity: orderItem.quantity})),
                });

            await this.auditLogService.record(actorUserId, 'whatsapp-order.confirm', 'WhatsAppOrder', orderId);
            this.revalidationService.revalidate(['products']);
            this.logger.log(`confirm → success id=${orderId}`);
            return {message: 'Pedido confirmado. El stock se actualizó.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`confirm → failed id=${orderId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async cancel(orderId: string, actorUserId: string): Promise<{message: string}>
    {
        try
        {
            await this.findPendingOrder(orderId);
            await this.prisma.whatsAppOrder.update({where: {id: orderId}, data: {status: WhatsAppOrderStatus.CANCELLED}});

            await this.auditLogService.record(actorUserId, 'whatsapp-order.cancel', 'WhatsAppOrder', orderId);
            this.logger.log(`cancel → success id=${orderId}`);
            return {message: 'Pedido cancelado.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`cancel → failed id=${orderId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── HELPERS ─────────────────────────────────────────────────────────────────

    private async findPendingOrder(orderId: string)
    {
        const order = await this.prisma.whatsAppOrder.findUnique({where: {id: orderId}, include: {items: true}});
        if (!order) throw new BusinessException(ErrorCode.ORDER_001);
        if (order.status !== WhatsAppOrderStatus.SENT) throw new BusinessException(ErrorCode.ORDER_002);
        return order;
    }
}
