import type {SettingEntity} from '../modules/setting/entities/setting.entity.js';
import type {SettingKey} from '../modules/setting/setting-keys.js';

// {storeInfo: {...}, socialLinks: {...}}: las claves sin guardar no aparecen
export type PublicSettings = Partial<Record<SettingKey, SettingEntity['value']>>;
