// Claves de configuración que el panel puede editar. Todas son públicas (las lee la tienda):
// nunca guardar aquí secretos, que van solo en variables de entorno.
export const SETTING_KEYS = [
    'storeInfo',       // nombre comercial, datos legales (razón social, NIT, correos), dirección y ciudad
    'socialLinks',     // instagram, facebook, tiktok
    'announcementBar', // texto de la barra superior y si está activa
    'shippingNotice',  // texto sobre envíos y cobertura
    'whatsapp',        // número de ventas, horario, plantillas de mensajes y aviso fuera de horario
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];
