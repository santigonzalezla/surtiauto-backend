import {OrderPricingService} from './order-pricing.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import type {PrismaService} from '../prisma/prisma.service.js';

const filterProduct = {
    id: 'product-filter', name: 'Filtro', sku: 'FIL-1', slug: 'filtro', stock: 40, basePrice: 18_000,
    priceTiers: [{minQuantity: 6, unitPrice: 16_200}, {minQuantity: 12, unitPrice: 15_000}],
};
const soldOutProduct = {...filterProduct, id: 'product-sold-out', stock: 0, priceTiers: []};

const buildService = (products: object[]) =>
{
    const prismaMock = {product: {findMany: vi.fn().mockResolvedValue(products)}} as unknown as PrismaService;
    return new OrderPricingService(prismaMock);
};

const expectErrorCode = async (pendingQuote: Promise<unknown>, expectedCode: ErrorCode) =>
{
    const thrownError = await pendingQuote.catch((quoteError: unknown) => quoteError);
    expect(thrownError).toBeInstanceOf(BusinessException);
    expect((thrownError as BusinessException).errorDefinition.code).toBe(expectedCode);
};

describe('OrderPricingService', () =>
{
    it('suma líneas repetidas del mismo producto y aplica la escala sobre el total', async () =>
    {
        const orderQuote = await buildService([filterProduct]).quote([{productId: 'product-filter', quantity: 4}, {productId: 'product-filter', quantity: 2}]);

        expect(orderQuote.lines).toHaveLength(1);
        expect(orderQuote.lines[0].unitPrice).toBe(16_200);
        expect(orderQuote.total).toBe(97_200);
        expect(orderQuote.lines[0].nextTier).toEqual({minQuantity: 12, unitPrice: 15_000});
    });

    it('responde STOCK_001 si piden más de lo disponible', async () =>
    {
        await expectErrorCode(buildService([filterProduct]).quote([{productId: 'product-filter', quantity: 41}]), ErrorCode.STOCK_001);
    });

    it('responde STOCK_002 si el producto está agotado', async () =>
    {
        await expectErrorCode(buildService([soldOutProduct]).quote([{productId: 'product-sold-out', quantity: 1}]), ErrorCode.STOCK_002);
    });

    it('responde CART_001 con cantidad menor a 1', async () =>
    {
        await expectErrorCode(buildService([filterProduct]).quote([{productId: 'product-filter', quantity: 0}]), ErrorCode.CART_001);
    });

    it('responde PROD_001 si el producto no está publicado', async () =>
    {
        await expectErrorCode(buildService([]).quote([{productId: 'product-missing', quantity: 1}]), ErrorCode.PROD_001);
    });
});
