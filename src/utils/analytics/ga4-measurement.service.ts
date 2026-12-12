import {Injectable, Logger} from '@nestjs/common';
import {environmentVariables} from '../../config/index.js';

export interface PurchaseEvent
{
    clientId:      string;
    transactionId: string;
    value:         number;
    items:         {itemId: string; itemName: string; price: number; quantity: number}[];
}

const MEASUREMENT_PROTOCOL_URL = 'https://www.google-analytics.com/mp/collect';

// GA4 Measurement Protocol: la venta real ocurre en WhatsApp, así que el purchase
// se envía desde el backend cuando el equipo confirma el pedido. Nunca hace fallar la confirmación.
@Injectable()
export class Ga4MeasurementService
{
    private readonly logger = new Logger(Ga4MeasurementService.name);

    isConfigured(): boolean
    {
        return Boolean(environmentVariables.ga4MeasurementId && environmentVariables.ga4ApiSecret);
    }

    async sendPurchase(purchaseEvent: PurchaseEvent): Promise<void>
    {
        if (!this.isConfigured()) return;

        const requestUrl = `${MEASUREMENT_PROTOCOL_URL}?measurement_id=${environmentVariables.ga4MeasurementId}&api_secret=${environmentVariables.ga4ApiSecret}`;
        const requestBody = {
            client_id: purchaseEvent.clientId,
            events:    [{
                name:   'purchase',
                params: {
                    currency:       'COP',
                    value:          purchaseEvent.value,
                    transaction_id: purchaseEvent.transactionId,
                    items:          purchaseEvent.items.map(purchaseItem => ({
                        item_id:   purchaseItem.itemId,
                        item_name: purchaseItem.itemName,
                        price:     purchaseItem.price,
                        quantity:  purchaseItem.quantity,
                    })),
                },
            }],
        };

        try
        {
            const response = await fetch(requestUrl, {method: 'POST', body: JSON.stringify(requestBody), signal: AbortSignal.timeout(5_000)});
            if (!response.ok) this.logger.warn(`sendPurchase → status ${response.status} transactionId=${purchaseEvent.transactionId}`);
            else this.logger.log(`sendPurchase → success transactionId=${purchaseEvent.transactionId}`);
        }
        catch (requestError)
        {
            this.logger.warn(`sendPurchase → GA4 no disponible: ${String(requestError)}`);
        }
    }
}
