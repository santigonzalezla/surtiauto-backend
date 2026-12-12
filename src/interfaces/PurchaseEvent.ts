// Venta confirmada que se envía a GA4 por Measurement Protocol
export interface PurchaseEvent
{
    clientId:      string;
    transactionId: string;
    value:         number;
    items:         {itemId: string; itemName: string; price: number; quantity: number}[];
}
