import {WhatsAppOrderStatus, type Prisma, type WhatsAppOrder, type WhatsAppOrderItem} from '../../../../generated/prisma/client.js';

export {WhatsAppOrderStatus};

export class WhatsAppOrderEntity implements WhatsAppOrder
{
    id:           string;
    numId:        number;
    status:       WhatsAppOrderStatus;
    customerName: string | null;
    customerNote: string | null;
    total:        Prisma.Decimal;
    itemCount:    number;
    gaClientId:   string | null;
    confirmedAt:  Date | null;
    createdAt:    Date;
    updatedAt:    Date;
}

export class WhatsAppOrderItemEntity implements WhatsAppOrderItem
{
    id:          string;
    orderId:     string;
    productId:   string;
    productName: string;
    sku:         string;
    quantity:    number;
    unitPrice:   Prisma.Decimal;
    lineTotal:   Prisma.Decimal;
    basePrice:       Prisma.Decimal | null;
    tierMinQuantity: number | null;
    tierMaxQuantity: number | null;
}

// ─── PANEL ─────────────────────────────────────────────────────────────────────
// Montos como number (COP) y sin el client id de GA4, que es dato de analítica, no del equipo de ventas.

export class WhatsAppOrderLineEntity implements Pick<WhatsAppOrderItemEntity, 'productId' | 'productName' | 'sku' | 'quantity' | 'tierMinQuantity' | 'tierMaxQuantity'>
{
    productId:       string;
    productName:     string;
    sku:             string;
    quantity:        number;
    unitPrice:       number;
    lineTotal:       number;
    basePrice:       number | null;
    tierMinQuantity: number | null;
    tierMaxQuantity: number | null;
    imageUrl:        string | null;   // foto actual del producto (la del pedido no se guarda)
}

export class WhatsAppOrderSummaryEntity implements Omit<WhatsAppOrderEntity, 'gaClientId' | 'total'>
{
    id:           string;
    numId:        number;
    status:       WhatsAppOrderStatus;
    customerName: string | null;
    customerNote: string | null;
    total:        number;
    itemCount:    number;
    confirmedAt:  Date | null;
    createdAt:    Date;
    updatedAt:    Date;
    items:        WhatsAppOrderLineEntity[];
}
