// Imágenes del bucket o de la tienda: rutas propias ("/img/…") o https. Nunca http ni "//otro-sitio".
export const SAFE_IMAGE_URL_PATTERN = /^(https:\/\/[^\s]+|\/(?!\/)[^\s]*)$/;

export const isSafeImageUrl = (url: string): boolean => SAFE_IMAGE_URL_PATTERN.test(url);
