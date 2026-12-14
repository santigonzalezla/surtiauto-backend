import {Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {ProductStatus} from '../product/entities/product.entity.js';
import {WhatsAppOrderStatus} from '../whatsapp-order/entities/whatsapp-order.entity.js';
import type {DashboardSummary} from '../../interfaces/DashboardSummary.js';
import type {DashboardActivity} from '../../interfaces/DashboardActivity.js';
import {buildActivityRange, listDayKeys, toBogotaDayKey} from './activity-range.util.js';

const LOW_STOCK_THRESHOLD = 5;
const RECENT_DAYS         = 30;
const DEFAULT_ACTIVITY_DAYS = 14;
const TOP_PRODUCTS_LIMIT  = 5;
const RECENT_ORDERS_LIMIT = 5;

@Injectable()
export class DashboardService
{
    private readonly logger = new Logger(DashboardService.name);

    constructor(private readonly prisma: PrismaService) {}

    async summary(): Promise<DashboardSummary>
    {
        try
        {
            const liveProduct = {deletedAt: null};
            const since       = new Date(Date.now() - RECENT_DAYS * 86_400_000);

            const [published, draft, archived, trash, withoutImages, outOfStock, lowStock, categories, pendingOrders, confirmedOrders] = await this.prisma.$transaction([
                this.prisma.product.count({where: {...liveProduct, status: ProductStatus.PUBLISHED}}),
                this.prisma.product.count({where: {...liveProduct, status: ProductStatus.DRAFT}}),
                this.prisma.product.count({where: {...liveProduct, status: ProductStatus.ARCHIVED}}),
                this.prisma.product.count({where: {deletedAt: {not: null}}}),
                this.prisma.product.count({where: {...liveProduct, images: {none: {}}}}),
                this.prisma.product.count({where: {...liveProduct, status: ProductStatus.PUBLISHED, stock: 0}}),
                this.prisma.product.count({where: {...liveProduct, status: ProductStatus.PUBLISHED, stock: {gt: 0, lte: LOW_STOCK_THRESHOLD}}}),
                this.prisma.category.count({where: {deletedAt: null}}),
                this.prisma.whatsAppOrder.count({where: {status: WhatsAppOrderStatus.SENT}}),
                this.prisma.whatsAppOrder.aggregate({where: {status: WhatsAppOrderStatus.CONFIRMED, confirmedAt: {gte: since}}, _count: {_all: true}, _sum: {total: true}}),
            ]);

            const missingSearches = await this.prisma.searchLog.groupBy({
                by:      ['normalizedTerm'],
                where:   {resultCount: 0, createdAt: {gte: since}},
                _count:  {normalizedTerm: true},
                orderBy: {_count: {normalizedTerm: 'desc'}},
                take:    10,
            });

            return {
                products:   {published, draft, archived, trash, withoutImages, outOfStock, lowStock},
                categories,
                orders:     {
                    pending:             pendingOrders,
                    confirmedLast30Days: confirmedOrders._count._all,
                    revenueLast30Days:   Number(confirmedOrders._sum.total ?? 0),
                },
                topMissingSearches: missingSearches.map(missingSearch => ({term: missingSearch.normalizedTerm, count: missingSearch._count.normalizedTerm})),
            };
        }
        catch (error)
        {
            this.logger.error('summary → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async activity(days: number = DEFAULT_ACTIVITY_DAYS): Promise<DashboardActivity>
    {
        try
        {
            const range       = buildActivityRange(days, new Date());
            const activeOrder = {status: {not: WhatsAppOrderStatus.CANCELLED}};

            const [orders, recentOrders, outOfStock, published] = await Promise.all([
                this.prisma.whatsAppOrder.findMany({
                    where:  {...activeOrder, createdAt: {gte: range.previousStart, lte: range.end}},
                    select: {
                        createdAt: true,
                        total:     true,
                        items:     {select: {productId: true, productName: true, quantity: true, unitPrice: true, product: {select: {basePrice: true}}}},
                    },
                }),
                this.prisma.whatsAppOrder.findMany({
                    orderBy: {createdAt: 'desc'},
                    take:    RECENT_ORDERS_LIMIT,
                    select:  {id: true, numId: true, status: true, itemCount: true, total: true, createdAt: true, items: {select: {productName: true}}},
                }),
                this.prisma.product.count({where: {deletedAt: null, status: ProductStatus.PUBLISHED, stock: 0}}),
                this.prisma.product.count({where: {deletedAt: null, status: ProductStatus.PUBLISHED}}),
            ]);

            const currentOrders  = orders.filter(order => order.createdAt >= range.start);
            const previousOrders = orders.filter(order => order.createdAt < range.start);

            const sumTotals         = (orderList: typeof orders) => orderList.reduce((sum, order) => sum + Number(order.total), 0);
            const usesVolumePrice   = (order: typeof orders[number]) => order.items.some(orderItem => Number(orderItem.unitPrice) < Number(orderItem.product.basePrice));
            const volumePercent     = (orderList: typeof orders) => orderList.length === 0 ? 0 : Math.round(orderList.filter(usesVolumePrice).length / orderList.length * 100);

            const dailyByKey = new Map(listDayKeys(range).map(dayKey => [dayKey, {date: dayKey, orders: 0, total: 0}]));
            const unitsByProduct = new Map<string, {productId: string; name: string; units: number}>();

            for (const order of currentOrders)
            {
                const dayEntry = dailyByKey.get(toBogotaDayKey(order.createdAt));
                if (dayEntry)
                {
                    dayEntry.orders += 1;
                    dayEntry.total  += Number(order.total);
                }

                for (const orderItem of order.items)
                {
                    const productEntry = unitsByProduct.get(orderItem.productId) ?? {productId: orderItem.productId, name: orderItem.productName, units: 0};
                    productEntry.units += orderItem.quantity;
                    unitsByProduct.set(orderItem.productId, productEntry);
                }
            }

            const topProducts = [...unitsByProduct.values()].sort((first, second) => second.units - first.units).slice(0, TOP_PRODUCTS_LIMIT);
            const coverImages = await this.prisma.productImage.findMany({
                where:   {productId: {in: topProducts.map(topProduct => topProduct.productId)}},
                orderBy: {sortOrder: 'asc'},
                select:  {productId: true, url: true},
            });

            return {
                days,
                orders:         {current: currentOrders.length, previous: previousOrders.length},
                estimatedValue: {current: sumTotals(currentOrders), previous: sumTotals(previousOrders)},
                volumeShare:    {current: volumePercent(currentOrders), previous: volumePercent(previousOrders)},
                stock:          {outOfStock, published},
                daily:          [...dailyByKey.values()],
                topProducts:    topProducts.map(topProduct => ({...topProduct, imageUrl: coverImages.find(image => image.productId === topProduct.productId)?.url ?? null})),
                recentOrders:   recentOrders.map(({items, total, ...order}) => ({...order, total: Number(total), productNames: items.map(orderItem => orderItem.productName)})),
            };
        }
        catch (error)
        {
            this.logger.error('activity → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }
}
