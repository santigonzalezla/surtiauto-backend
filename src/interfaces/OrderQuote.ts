import type {PriceTierInput} from './PriceTierInput.js';

export interface QuotedLine
{
    productId:   string;
    productName: string;
    sku:         string;
    slug:        string;
    quantity:    number;
    unitPrice:   number;
    lineTotal:   number;
    basePrice:   number;          // precio de 1 unidad ese día: de ahí sale el ahorro por volumen
    appliedTier: {minQuantity: number; maxQuantity: number | null} | null;
    stock:       number;
    // "Lleva N más y paga X c/u": el carrito lo muestra para empujar la siguiente escala
    nextTier:    PriceTierInput | null;
}

// Carrito calculado en el servidor con las escalas vigentes
export interface OrderQuote
{
    lines:     QuotedLine[];
    total:     number;
    itemCount: number;
}

// Línea que va en el texto del mensaje de WhatsApp
export interface OrderMessageLine
{
    productName: string;
    sku:         string;
    quantity:    number;
    unitPrice:   number;
    lineTotal:   number;
}

// Respuesta al crear el pedido: el número para el cliente y el enlace que abre el chat
export interface CreatedOrder
{
    orderNumber: number;
    total:       number;
    whatsappUrl: string;
}
