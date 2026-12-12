import {Injectable, Logger} from '@nestjs/common';
import {ProductStatus, WhatsAppOrderStatus} from '../../../generated/prisma/client.js';
import {PrismaService} from '../prisma/prisma.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';

const LOW_STOCK_THRESHOLD = 5;
const RECENT_DAYS         = 30;

export interface DashboardSummary
{
    products:      {published: number; draft: number; archived: number; trash: number; withoutImages: number; outOfStock: number; lowStock: number};
    categories:    number;
    orders:        {pending: number; confirmedLast30Days: number; revenueLast30Days: number};
    // Lo que la gente busca y no encuentra: guía para ampliar el catálogo
    topMissingSearches: {term: string; count: number}[];
}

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
}
