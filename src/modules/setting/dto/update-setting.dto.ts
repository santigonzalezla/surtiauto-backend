import {ApiProperty} from '@nestjs/swagger';
import {IsObject} from 'class-validator';
import {Transform} from 'class-transformer';
import {stripHtml, trimMultilineText} from '../../../common/security/sanitize.util.js';

const MAX_SETTING_DEPTH = 3;

// Limpia cada texto del objeto (sin HTML) y corta la profundidad para evitar objetos abusivos
const sanitizeSettingValue = (value: unknown, depth = 0): unknown =>
{
    if (typeof value === 'string') return trimMultilineText(stripHtml(value));   // las plantillas de WhatsApp llevan renglones
    if (depth >= MAX_SETTING_DEPTH || value === null || typeof value !== 'object') return typeof value === 'object' ? null : value;
    if (Array.isArray(value)) return value.slice(0, 20).map(arrayItem => sanitizeSettingValue(arrayItem, depth + 1));

    return Object.fromEntries(Object.entries(value).slice(0, 30).map(([entryKey, entryValue]) => [entryKey, sanitizeSettingValue(entryValue, depth + 1)]));
};

export class UpdateSettingDto
{
    @Transform(({value}) => sanitizeSettingValue(value))
    @IsObject()
    @ApiProperty({description: 'Valor de la configuración (objeto JSON, solo textos planos, números y booleanos)'})
    value: Record<string, unknown>;
}
