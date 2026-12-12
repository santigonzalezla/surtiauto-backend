// Claves de configuración que el panel puede editar. Todas son públicas (las lee la tienda):
// nunca guardar aquí secretos, que van solo en variables de entorno.
export const SETTING_KEYS = [
    'storeInfo',       // nombre comercial, dirección, ciudad, horario
    'socialLinks',     // instagram, facebook, tiktok
    'announcementBar', // texto de la barra superior y si está activa
    'shippingNotice',  // texto sobre envíos y cobertura
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];
