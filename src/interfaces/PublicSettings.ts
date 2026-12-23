import type {SettingEntity} from '../modules/setting/entities/setting.entity.js';
import type {SettingKey} from '../modules/setting/setting-keys.js';
import type {WhatsAppSettings} from './WhatsAppSettings.js';

// {storeInfo: {...}, socialLinks: {...}}: las claves sin guardar no aparecen; whatsapp siempre viene completo
export type PublicSettings = Partial<Record<Exclude<SettingKey, 'whatsapp'>, SettingEntity['value']>> & {whatsapp?: WhatsAppSettings};
