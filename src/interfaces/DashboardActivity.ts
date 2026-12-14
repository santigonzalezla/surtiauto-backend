import type {WhatsAppOrderStatus} from '../modules/whatsapp-order/entities/whatsapp-order.entity.js';

export interface ActivityComparison
{
    current:  number;
    previous: number;
}

// Actividad de pedidos por WhatsApp en un rango (no incluye los cancelados)
export interface DashboardActivity
{
    days:          number;
    orders:        ActivityComparison;
    // Suma de los totales estimados (el precio final se cierra en el chat)
    estimatedValue: ActivityComparison;
    // % de pedidos con al menos una línea por debajo del precio base, por escala
    volumeShare:   ActivityComparison;
    stock:         {outOfStock: number; published: number};
    daily:         {date: string; orders: number; total: number}[];
    topProducts:   {productId: string; name: string; units: number; imageUrl: string | null}[];
    recentOrders:  {id: string; numId: number; status: WhatsAppOrderStatus; itemCount: number; total: number; createdAt: Date; productNames: string[]}[];
}
