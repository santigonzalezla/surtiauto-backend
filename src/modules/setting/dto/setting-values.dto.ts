import {Type} from 'class-transformer';
import {
    ArrayMaxSize, ArrayUnique, Contains, IsBoolean, IsEmail, IsInt, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';

// ─── VALOR DE CADA CLAVE DE CONFIGURACIÓN ──────────────────────────────────────
// PATCH /setting/:key valida el `value` con la clase de su clave (setting-value.util.ts).
// Los textos ya llegan sin HTML (UpdateSettingDto); aquí van los límites y formatos.

const HTTPS_URL    = {protocols: ['https'], require_protocol: true};
const HOUR_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class StoreInfoSettingValue
{
    @IsOptional()
    @IsString()
    @MaxLength(80)
    name?: string;

    @IsOptional()
    @IsString()
    @MaxLength(120)
    legalName?: string;

    @IsOptional()
    @IsString()
    @Matches(/^[\d.]{6,15}-?\d?$/, {message: 'Escribe el NIT con números (900.123.456-7).'})
    taxId?: string;

    @IsOptional()
    @IsString()
    @MaxLength(160)
    address?: string;

    @IsOptional()
    @IsString()
    @MaxLength(80)
    city?: string;

    @IsOptional()
    @IsEmail({}, {message: 'Escribe un correo válido.'})
    @MaxLength(160)
    email?: string;

    @IsOptional()
    @IsEmail({}, {message: 'Escribe un correo válido.'})
    @MaxLength(160)
    privacyEmail?: string;
}

export class SocialLinksSettingValue
{
    @IsOptional()
    @IsUrl(HTTPS_URL, {message: 'Pega el enlace completo, con https://'})
    @MaxLength(200)
    instagram?: string;

    @IsOptional()
    @IsUrl(HTTPS_URL, {message: 'Pega el enlace completo, con https://'})
    @MaxLength(200)
    facebook?: string;

    @IsOptional()
    @IsUrl(HTTPS_URL, {message: 'Pega el enlace completo, con https://'})
    @MaxLength(200)
    tiktok?: string;
}

export class AnnouncementBarSettingValue
{
    @IsString()
    @MaxLength(120, {message: 'Máximo 120 caracteres: la barra es de una sola línea.'})
    text: string;

    @IsBoolean()
    isActive: boolean;
}

export class ShippingNoticeSettingValue
{
    @IsString()
    @MaxLength(300)
    text: string;
}

export class WhatsAppScheduleValue
{
    @ArrayMaxSize(7)
    @ArrayUnique()
    @IsInt({each: true})
    @Min(1, {each: true})
    @Max(7, {each: true})
    days: number[];

    @Matches(HOUR_PATTERN, {message: 'Usa el formato 24 h (08:00).'})
    opensAt: string;

    @Matches(HOUR_PATTERN, {message: 'Usa el formato 24 h (18:00).'})
    closesAt: string;
}

export class AfterHoursNoticeValue
{
    @IsBoolean()
    isActive: boolean;

    @IsString()
    @MaxLength(160)
    text: string;
}

export class WhatsAppSettingValue
{
    @Matches(/^57\d{10}$/, {message: 'Escribe el número con el indicativo 57 y los 10 dígitos (573001234567).'})
    number: string;

    @ValidateNested()
    @Type(() => WhatsAppScheduleValue)
    schedule: WhatsAppScheduleValue;

    // Sin {items} ni {total} el pedido llegaría vacío al chat
    @IsString()
    @MaxLength(600)
    @Matches(/(?=[\s\S]*\{items\})(?=[\s\S]*\{total\})/, {message: 'La plantilla debe incluir {items} y {total}: ahí van los productos y el total.'})
    orderTemplate: string;

    @IsString()
    @MaxLength(300)
    @Contains('{producto}', {message: 'El mensaje debe incluir {producto}: ahí va la referencia que mira el cliente.'})
    helpTemplate: string;

    @ValidateNested()
    @Type(() => AfterHoursNoticeValue)
    afterHoursNotice: AfterHoursNoticeValue;
}
