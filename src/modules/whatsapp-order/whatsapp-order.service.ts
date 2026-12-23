import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import type {WhatsAppOrderInclude, WhatsAppOrderPayload} from '../prisma/prisma.types.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {RevalidationService} from '../../utils/revalidation/revalidation.service.js';
import {Ga4MeasurementService} from '../../utils/analytics/ga4-measurement.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import type {Paginated} from '../../interfaces/Paginated.js';
import {OrderPricingService} from './order-pricing.service.js';
import {buildOrderMessage, buildWhatsAppUrl} from './whatsapp-message.util.js';
import {SettingService} from '../setting/setting.service.js';
import {CreateWhatsAppOrderDto} from './dto/create-whatsapp-order.dto.js';
import {WhatsAppOrderFiltersDto} from './dto/whatsapp-order-filters.dto.js';
import {WhatsAppOrderStatus, type WhatsAppOrderSummaryEntity} from './entities/whatsapp-order.entity.js';
import {buildOrdersCsv} from './order-csv.util.js';
import type {OrderInboxSummary} from '../../interfaces/OrderInboxSummary.js';
import type {OrderCsvExport} from '../../interfaces/OrderCsvExport.js';
import type {CreatedOrder, OrderQuote} from '../../interfaces/OrderQuote.js';

const ORDER_LIST_INCLUDE = {
    items: {
        select: {
            productId: true, productName: true, sku: true, quantity: true, unitPrice: true, lineTotal: true,
            basePrice: true, tierMinQuantity: true, tierMaxQuantity: true,
            product:   {select: {images: {select: {url: true}, orderBy: {sortOrder: 'asc'}, take: 1}}},
        },
    },
} as const satisfies WhatsAppOrderInclude;

// Ventana del subtítulo "N pedidos en 14 días" y tope de filas del CSV
const RECENT_DAYS      = 14;
const EXPORT_MAX_ROWS  = 5_000;

type OrderWithLines = WhatsAppOrderPayload<typeof ORDER_LIST_INCLUDE>;

// Montos a number, sin el client id de GA4 y con la foto actual de cada producto
const toOrderSummary = ({gaClientId: _gaClientId, ...order}: OrderWithLines): WhatsAppOrderSummaryEntity => ({
    ...order,
    total: Number(order.total),
    items: order.items.map(({product, ...orderItem}) => ({
        ...orderItem,
        unitPrice: Number(orderItem.unitPrice),
        lineTotal: Number(orderItem.lineTotal),
        basePrice: orderItem.basePrice === null ? null : Number(orderItem.basePrice),
        imageUrl:  product.images[0]?.url ?? null,
    })),
});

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
        private readonly settingService:        SettingService,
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
                            basePrice:       quotedLine.basePrice,
                            tierMinQuantity: quotedLine.appliedTier?.minQuantity,
                            tierMaxQuantity: quotedLine.appliedTier?.maxQuantity,
                        })),
                    },
                },
                select: {id: true, numId: true},
            });

            // Número y plantilla los define el admin en Configuración
            const whatsapp = await this.settingService.findWhatsAppSettings();
            const message  = buildOrderMessage(whatsapp.orderTemplate, {orderNumber: order.numId, orderLines: orderQuote.lines, total: orderQuote.total, customerNote: dto.customerNote});
            this.logger.log(`create → success id=${order.id} total=${orderQuote.total}`);
            return {orderNumber: order.numId, total: orderQuote.total, whatsappUrl: buildWhatsAppUrl(whatsapp.number, message)};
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

            return {data: orders.map(toOrderSummary), total, page, limit};
        }
        catch (error)
        {
            this.logger.error('findAll → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Un pedido suelto: el dashboard enlaza a pedidos que pueden no estar en la pestaña abierta
    async findOne(orderId: string): Promise<WhatsAppOrderSummaryEntity>
    {
        try
        {
            const order = await this.prisma.whatsAppOrder.findUnique({where: {id: orderId}, include: ORDER_LIST_INCLUDE});
            if (!order) throw new BusinessException(ErrorCode.ORDER_001);
            return toOrderSummary(order);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`findOne → failed id=${orderId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Conteos para las pestañas: un solo groupBy más el conteo de los últimos días
    async summary(): Promise<OrderInboxSummary>
    {
        try
        {
            const recentSince = new Date(Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000);
            const [countsByStatus, recentCount] = await this.prisma.$transaction([
                this.prisma.whatsAppOrder.groupBy({by: ['status'], _count: {_all: true}, orderBy: {status: 'asc'}}),
                this.prisma.whatsAppOrder.count({where: {createdAt: {gte: recentSince}}}),
            ]);

            const countOf = (status: WhatsAppOrderStatus): number =>
            {
                const statusGroup = countsByStatus.find(group => group.status === status);
                return typeof statusGroup?._count === 'object' ? (statusGroup._count._all ?? 0) : 0;
            };
            const pending   = countOf(WhatsAppOrderStatus.SENT);
            const confirmed = countOf(WhatsAppOrderStatus.CONFIRMED);
            const cancelled = countOf(WhatsAppOrderStatus.CANCELLED);

            return {pending, confirmed, cancelled, total: pending + confirmed + cancelled, recentDays: RECENT_DAYS, recentCount};
        }
        catch (error)
        {
            this.logger.error('summary → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // CSV de los pedidos (del filtro actual), más recientes primero
    async exportCsv(filters: WhatsAppOrderFiltersDto, actorUserId: string): Promise<OrderCsvExport>
    {
        try
        {
            const orders = await this.prisma.whatsAppOrder.findMany({
                where:   filters.status ? {status: filters.status} : {},
                orderBy: {createdAt: 'desc'},
                take:    EXPORT_MAX_ROWS,
                include: {items: {select: {productName: true, sku: true, quantity: true, unitPrice: true}}},
            });

            const content = buildOrdersCsv(orders.map(order => ({
                ...order,
                total: Number(order.total),
                items: order.items.map(orderItem => ({...orderItem, unitPrice: Number(orderItem.unitPrice)})),
            })));

            await this.auditLogService.record(actorUserId, 'whatsapp-order.export', 'WhatsAppOrder', filters.status ?? 'ALL');
            const today = new Date().toISOString().slice(0, 10);
            this.logger.log(`exportCsv → success rows=${orders.length}`);
            return {fileName: `pedidos-surtiauto-${today}.csv`, content, rowCount: orders.length};
        }
        catch (error)
        {
            this.logger.error('exportCsv → failed', error as Error);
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
