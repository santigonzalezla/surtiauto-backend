// "  Filtro ACEITE   Spárk " → "filtro aceite spark" (sin tildes, minúsculas, espacios simples)
export const normalizeSearchTerm = (searchTerm: string): string =>
    searchTerm
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

// % y _ son comodines de LIKE: se escapan para que el cliente no los use
export const escapeLikePattern = (normalizedTerm: string): string =>
    normalizedTerm.replace(/[\\%_]/g, character => `\\${character}`);
