import {stripHtml, trimText} from '../../common/security/sanitize.util.js';

// Ajustes libres de una sección (JSON): solo se guardan textos, números, booleanos, listas de textos
// (medidas de llanta) y enlaces {label, href}. Todo lo demás se descarta en silencio.

const MAX_SETTINGS     = 20;
const MAX_LIST_ITEMS   = 24;
const MAX_TEXT_LENGTH  = 300;

const cleanText = (rawValue: string): string => String(stripHtml(trimText(rawValue))).slice(0, MAX_TEXT_LENGTH);

// Un enlace lleva a una ruta de la tienda ("/catalogo") o al chat de ventas ("whatsapp"); nunca a otro sitio
export const isSafeHref = (href: string): boolean => href === 'whatsapp' || /^\/(?!\/)[^\s]*$/.test(href);

// Imágenes del bucket o de la tienda: rutas propias o https
export const isSafeImageUrl = (url: string): boolean => /^https:\/\/[^\s]+$/.test(url) || /^\/(?!\/)[^\s]*$/.test(url);

type SafeSettingValue = string | number | boolean | string[] | {label: string; href: string};

const cleanSettingValue = (settingKey: string, rawValue: unknown): SafeSettingValue | undefined =>
{
    if (typeof rawValue === 'number')  return Number.isFinite(rawValue) ? rawValue : undefined;
    if (typeof rawValue === 'boolean') return rawValue;

    if (typeof rawValue === 'string')
    {
        const text = cleanText(rawValue);
        if (settingKey === 'imageUrl' && text && !isSafeImageUrl(text)) return undefined;
        return text;
    }

    if (Array.isArray(rawValue))
        return rawValue.filter((item): item is string => typeof item === 'string').map(cleanText).filter(Boolean).slice(0, MAX_LIST_ITEMS);

    if (rawValue && typeof rawValue === 'object')
    {
        const {label, href} = rawValue as {label?: unknown; href?: unknown};
        if (typeof label !== 'string' || typeof href !== 'string') return undefined;
        const cleanLabel = cleanText(label);
        const cleanHref  = href.trim();
        return cleanLabel && isSafeHref(cleanHref) ? {label: cleanLabel, href: cleanHref} : undefined;
    }

    return undefined;
};

export const sanitizeSectionSettings = (settings: Record<string, unknown>): Record<string, SafeSettingValue> =>
{
    const safeEntries = Object.entries(settings)
        .slice(0, MAX_SETTINGS)
        .map(([settingKey, rawValue]) => [settingKey, cleanSettingValue(settingKey, rawValue)] as const)
        .filter((entry): entry is readonly [string, SafeSettingValue] => entry[1] !== undefined);

    return Object.fromEntries(safeEntries);
};
