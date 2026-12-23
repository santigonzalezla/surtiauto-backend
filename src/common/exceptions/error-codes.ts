import {HttpStatus} from '@nestjs/common';
import type {ErrorDefinition} from '../../interfaces/ApiError.js';

// ─── CATÁLOGO DE CÓDIGOS DE ERROR ──────────────────────────────────────────────
// Único lugar donde vive el texto que ve el cliente. Los códigos nunca se reutilizan
// ni se renumeran: el frontend reacciona a ellos (skill error-codes).

export enum ErrorCode
{
    STOCK_001 = 'STOCK_001',
    STOCK_002 = 'STOCK_002',
    CART_001  = 'CART_001',
    CART_002  = 'CART_002',
    PROD_001  = 'PROD_001',
    PROD_002  = 'PROD_002',
    PROD_003  = 'PROD_003',
    PROD_004  = 'PROD_004',
    TIER_001  = 'TIER_001',
    CAT_001   = 'CAT_001',
    CAT_002   = 'CAT_002',
    CAT_003   = 'CAT_003',
    ATTR_001  = 'ATTR_001',
    ATTR_002  = 'ATTR_002',
    ATTR_003  = 'ATTR_003',
    ATTR_004  = 'ATTR_004',
    SECT_001  = 'SECT_001',
    SECT_002  = 'SECT_002',
    SECT_003  = 'SECT_003',
    ORDER_001 = 'ORDER_001',
    ORDER_002 = 'ORDER_002',
    USER_001  = 'USER_001',
    USER_002  = 'USER_002',
    USER_003  = 'USER_003',
    INVITE_001 = 'INVITE_001',
    AUTH_001  = 'AUTH_001',
    AUTH_002  = 'AUTH_002',
    AUTH_003  = 'AUTH_003',
    AUTH_004  = 'AUTH_004',
    DATA_001  = 'DATA_001',
    DATA_002  = 'DATA_002',
    DATA_003  = 'DATA_003',
    FILE_001  = 'FILE_001',
    FILE_002  = 'FILE_002',
    FILE_003  = 'FILE_003',
    VAL_001   = 'VAL_001',
    RATE_001  = 'RATE_001',
    SRV_000   = 'SRV_000',
    SRV_001   = 'SRV_001',
    SRV_002   = 'SRV_002',
}

export const ERROR_CATALOG: Record<ErrorCode, ErrorDefinition> = {
    STOCK_001: {code: ErrorCode.STOCK_001, httpStatus: HttpStatus.CONFLICT,              message: 'No hay unidades suficientes de este producto. Quedan {available}.'},
    STOCK_002: {code: ErrorCode.STOCK_002, httpStatus: HttpStatus.CONFLICT,              message: 'Este producto está agotado. Escríbenos por WhatsApp y te avisamos.'},
    CART_001:  {code: ErrorCode.CART_001,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'La cantidad debe ser al menos 1.'},
    CART_002:  {code: ErrorCode.CART_002,  httpStatus: HttpStatus.CONFLICT,              message: 'El precio de un producto cambió. Revisa tu carrito.'},
    PROD_001:  {code: ErrorCode.PROD_001,  httpStatus: HttpStatus.NOT_FOUND,             message: 'No encontramos este producto.'},
    PROD_002:  {code: ErrorCode.PROD_002,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'Para publicar, el producto necesita al menos una imagen.'},
    PROD_003:  {code: ErrorCode.PROD_003,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'El precio antes del descuento debe ser mayor que el precio actual.'},
    PROD_004:  {code: ErrorCode.PROD_004,  httpStatus: HttpStatus.CONFLICT,              message: 'Ya existe otro producto con el SKU {sku}.'},
    TIER_001:  {code: ErrorCode.TIER_001,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'Las escalas de precio empiezan desde 2 unidades, no repiten cantidades y bajan de precio al subir la cantidad.'},
    CAT_001:   {code: ErrorCode.CAT_001,   httpStatus: HttpStatus.NOT_FOUND,             message: 'No encontramos esta categoría.'},
    CAT_002:   {code: ErrorCode.CAT_002,   httpStatus: HttpStatus.CONFLICT,              message: 'Esta categoría tiene {count} productos. Muévelos a otra categoría o envíalos a la papelera antes de borrarla.'},
    CAT_003:   {code: ErrorCode.CAT_003,   httpStatus: HttpStatus.BAD_REQUEST,           message: 'El orden debe incluir todas las categorías, una sola vez cada una.'},
    ATTR_001:  {code: ErrorCode.ATTR_001,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'El atributo no pertenece a la categoría de este producto.'},
    ATTR_002:  {code: ErrorCode.ATTR_002,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'El valor de "{attribute}" no es válido.'},
    ATTR_003:  {code: ErrorCode.ATTR_003,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'Para publicar, completa el atributo "{attribute}".'},
    ATTR_004:  {code: ErrorCode.ATTR_004,  httpStatus: HttpStatus.NOT_FOUND,             message: 'No encontramos este atributo.'},
    SECT_001:  {code: ErrorCode.SECT_001,  httpStatus: HttpStatus.NOT_FOUND,             message: 'No encontramos esta sección.'},
    SECT_002:  {code: ErrorCode.SECT_002,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'Este bloque es propio de la página: no se puede crear, eliminar ni cambiar de tipo.'},
    SECT_003:  {code: ErrorCode.SECT_003,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'El orden debe incluir todas las secciones del inicio, una sola vez cada una.'},
    ORDER_001: {code: ErrorCode.ORDER_001, httpStatus: HttpStatus.NOT_FOUND,             message: 'No encontramos este pedido.'},
    USER_001:  {code: ErrorCode.USER_001,  httpStatus: HttpStatus.NOT_FOUND,             message: 'No encontramos este usuario.'},
    USER_002:  {code: ErrorCode.USER_002,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'No puedes desactivarte, eliminarte ni quitarte el rol de administrador.'},
    USER_003:  {code: ErrorCode.USER_003,  httpStatus: HttpStatus.CONFLICT,              message: 'Esta persona ya ingresó al panel. Para darle otra contraseña usa “Restablecer contraseña”.'},
    INVITE_001: {code: ErrorCode.INVITE_001, httpStatus: HttpStatus.GONE,                message: 'Este enlace venció o ya se usó. Pídele a un administrador una invitación nueva.'},
    ORDER_002: {code: ErrorCode.ORDER_002, httpStatus: HttpStatus.CONFLICT,              message: 'Este pedido ya fue confirmado o cancelado.'},
    AUTH_001:  {code: ErrorCode.AUTH_001,  httpStatus: HttpStatus.UNAUTHORIZED,          message: 'Correo o contraseña incorrectos.'},
    AUTH_002:  {code: ErrorCode.AUTH_002,  httpStatus: HttpStatus.UNAUTHORIZED,          message: 'Tu sesión expiró. Inicia sesión de nuevo.'},
    AUTH_003:  {code: ErrorCode.AUTH_003,  httpStatus: HttpStatus.FORBIDDEN,             message: 'No tienes permisos para esta acción.'},
    AUTH_004:  {code: ErrorCode.AUTH_004,  httpStatus: HttpStatus.TOO_MANY_REQUESTS,     message: 'Demasiados intentos fallidos. Intenta de nuevo en {minutes} minutos.'},
    DATA_001:  {code: ErrorCode.DATA_001,  httpStatus: HttpStatus.NOT_FOUND,             message: 'No encontramos lo que buscas.'},
    DATA_002:  {code: ErrorCode.DATA_002,  httpStatus: HttpStatus.CONFLICT,              message: 'Ya existe un registro con esos datos.'},
    DATA_003:  {code: ErrorCode.DATA_003,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'El registro relacionado no existe.'},
    FILE_001:  {code: ErrorCode.FILE_001,  httpStatus: HttpStatus.PAYLOAD_TOO_LARGE,     message: 'El archivo supera el tamaño máximo permitido.'},
    FILE_002:  {code: ErrorCode.FILE_002,  httpStatus: HttpStatus.BAD_REQUEST,           message: 'El archivo no es una imagen válida.'},
    FILE_003:  {code: ErrorCode.FILE_003,  httpStatus: HttpStatus.SERVICE_UNAVAILABLE,   message: 'La subida de imágenes no está disponible en este momento.'},
    VAL_001:   {code: ErrorCode.VAL_001,   httpStatus: HttpStatus.BAD_REQUEST,           message: 'Revisa los datos marcados.'},
    RATE_001:  {code: ErrorCode.RATE_001,  httpStatus: HttpStatus.TOO_MANY_REQUESTS,     message: 'Hiciste demasiadas solicitudes. Espera un momento.'},
    SRV_000:   {code: ErrorCode.SRV_000,   httpStatus: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Algo salió mal. Intenta de nuevo en unos minutos.'},
    SRV_001:   {code: ErrorCode.SRV_001,   httpStatus: HttpStatus.REQUEST_TIMEOUT,       message: 'La solicitud tardó demasiado. Intenta de nuevo.'},
    SRV_002:   {code: ErrorCode.SRV_002,   httpStatus: HttpStatus.SERVICE_UNAVAILABLE,   message: 'El servicio no está disponible en este momento. Intenta de nuevo en unos minutos.'},
};

// Para las excepciones de Nest que no traen código propio (ruta inexistente, throttler...)
export const errorDefinitionFromStatus = (httpStatus: number): ErrorDefinition =>
{
    if (httpStatus === HttpStatus.TOO_MANY_REQUESTS)   return ERROR_CATALOG.RATE_001;
    if (httpStatus === HttpStatus.UNAUTHORIZED)        return ERROR_CATALOG.AUTH_002;
    if (httpStatus === HttpStatus.FORBIDDEN)           return ERROR_CATALOG.AUTH_003;
    if (httpStatus === HttpStatus.NOT_FOUND)           return ERROR_CATALOG.DATA_001;
    if (httpStatus === HttpStatus.REQUEST_TIMEOUT)     return ERROR_CATALOG.SRV_001;
    if (httpStatus === HttpStatus.PAYLOAD_TOO_LARGE)   return ERROR_CATALOG.FILE_001;
    if (httpStatus === HttpStatus.BAD_REQUEST)         return ERROR_CATALOG.VAL_001;
    if (httpStatus === HttpStatus.SERVICE_UNAVAILABLE) return ERROR_CATALOG.SRV_002;   // health/ready sin base de datos
    return ERROR_CATALOG.SRV_000;
};
