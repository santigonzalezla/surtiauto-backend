import {instanceToPlain, plainToInstance, type ClassConstructor} from 'class-transformer';
import {validate} from 'class-validator';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {flattenValidationErrors} from '../../common/pipes/validation.pipe.js';
import {
    AnnouncementBarSettingValue, ShippingNoticeSettingValue, SocialLinksSettingValue, StoreInfoSettingValue, WhatsAppSettingValue,
} from './dto/setting-values.dto.js';
import type {SettingKey} from './setting-keys.js';

const VALUE_CLASSES: Record<SettingKey, ClassConstructor<object>> = {
    storeInfo:       StoreInfoSettingValue,
    socialLinks:     SocialLinksSettingValue,
    announcementBar: AnnouncementBarSettingValue,
    shippingNotice:  ShippingNoticeSettingValue,
    whatsapp:        WhatsAppSettingValue,
};

// Valida el valor con la clase de su clave, con las mismas reglas del ValidationPipe global
// (campos extra prohibidos) y errores por campo bajo "value." para que el panel marque el campo exacto.
export const validateSettingValue = async (key: SettingKey, value: Record<string, unknown>): Promise<Record<string, unknown>> =>
{
    const typedValue       = plainToInstance(VALUE_CLASSES[key], value);
    const validationErrors = await validate(typedValue, {whitelist: true, forbidNonWhitelisted: true});
    if (validationErrors.length > 0) throw new BusinessException(ErrorCode.VAL_001, {}, flattenValidationErrors(validationErrors, 'value'));
    return instanceToPlain(typedValue);
};
