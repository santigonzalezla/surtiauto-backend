import {Injectable} from '@nestjs/common';
import {ProductStatus} from '../../../generated/prisma/client.js';
import {PrismaService} from '../prisma/prisma.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {findNextPriceTier, resolveUnitPrice, type PriceTierInput} from '../product/price-tier.util.js';
import type {OrderItemDto} from './dto/order-item.dto.js';

export interface QuotedLine
{
    productId:   string;
    productName: string;
    sku:         string;
    slug:        string;
    quantity:    number;
    unitPrice:   number;
    lineTotal:   number;
    stock:       number;
    // "Lleva N más y paga X c/u": el carrito lo muestra para empujar la siguiente escala
    nextTier:    PriceTierInput | null;
}

export interface OrderQuote
{
    lines:     QuotedLine[];
    total:     number;
    itemCount: number;
}

// Calcula el carrito con las escalas vigentes. El precio que manda el frontend nunca se usa.
@Injectable()
export class OrderPricingService
{
    constructor(private readonly prisma: PrismaService) {}

    async quote(orderItems: OrderItemDto[]): Promise<OrderQuote>
    {
        const mergedItems = this.mergeRepeatedProducts(orderItems);
        const products    = await this.prisma.product.findMany({
            where:   {id: {in: mergedItems.map(orderItem => orderItem.productId)}, status: ProductStatus.PUBLISHED, deletedAt: null},
            include: {priceTiers: {select: {minQuantity: true, unitPrice: true}}},
        });
        const productById = new Map(products.map(product => [product.id, product]));

        const lines = mergedItems.map(orderItem =>
        {
            const product = productById.get(orderItem.productId);
            if (!product) throw new BusinessException(ErrorCode.PROD_001);
            if (orderItem.quantity < 1) throw new BusinessException(ErrorCode.CART_001);
            if (product.stock === 0) throw new BusinessException(ErrorCode.STOCK_002, {productId: product.id});
            if (orderItem.quantity > product.stock) throw new BusinessException(ErrorCode.STOCK_001, {available: product.stock, productId: product.id});

            const priceTiers = product.priceTiers.map(priceTier => ({minQuantity: priceTier.minQuantity, unitPrice: Number(priceTier.unitPrice)}));
            const unitPrice  = resolveUnitPrice(Number(product.basePrice), priceTiers, orderItem.quantity);

            return {
                productId:   product.id,
                productName: product.name,
                sku:         product.sku,
                slug:        product.slug,
                quantity:    orderItem.quantity,
                unitPrice,
                lineTotal:   unitPrice * orderItem.quantity,
                stock:       product.stock,
                nextTier:    findNextPriceTier(priceTiers, orderItem.quantity),
            };
        });

        return {
            lines,
            total:     lines.reduce((runningTotal, quotedLine) => runningTotal + quotedLine.lineTotal, 0),
            itemCount: lines.reduce((runningCount, quotedLine) => runningCount + quotedLine.quantity, 0),
        };
    }

    // El mismo producto dos veces en el carrito cuenta como una línea (la escala se calcula sobre el total)
    private mergeRepeatedProducts(orderItems: OrderItemDto[]): OrderItemDto[]
    {
        const quantityByProduct = new Map<string, number>();
        for (const orderItem of orderItems)
            quantityByProduct.set(orderItem.productId, (quantityByProduct.get(orderItem.productId) ?? 0) + orderItem.quantity);

        return [...quantityByProduct.entries()].map(([productId, quantity]) => ({productId, quantity}));
    }
}
