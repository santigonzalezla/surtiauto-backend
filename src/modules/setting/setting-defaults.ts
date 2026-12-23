import {environmentVariables} from '../../config/index.js';
import type {WhatsAppSettings} from '../../interfaces/WhatsAppSettings.js';

// ─── VALORES POR DEFECTO ───────────────────────────────────────────────────────
// Mientras el admin no guarde la configuración de WhatsApp, la tienda y el pedido usan estos valores.
// El número sale de WHATSAPP_NUMBER para que un entorno recién creado funcione sin tocar el panel.

export const DEFAULT_ORDER_TEMPLATE = [
    'Hola, quiero hacer este pedido (#{pedido}):',
    '',
    '{items}',
    '',
    'Total: {total}',
    '',
    'Nota: {nota}',
].join('\n');

export const DEFAULT_HELP_TEMPLATE = 'Hola, necesito ayuda para encontrar la referencia de: {producto}';

export const buildDefaultWhatsAppSettings = (): WhatsAppSettings => ({
    number:           environmentVariables.whatsappNumber,
    schedule:         {days: [1, 2, 3, 4, 5, 6], opensAt: '08:00', closesAt: '18:00'},
    orderTemplate:    DEFAULT_ORDER_TEMPLATE,
    helpTemplate:     DEFAULT_HELP_TEMPLATE,
    afterHoursNotice: {isActive: false, text: 'Te respondemos mañana desde las 8:00 a. m.'},
});
