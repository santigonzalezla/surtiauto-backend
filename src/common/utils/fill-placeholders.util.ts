// 'Quedan {available}.' + {available: 3} → 'Quedan 3.'
// Un placeholder sin valor se deja tal cual, para que el error salte a la vista en pruebas.
export const fillPlaceholders = (template: string, params: Record<string, string | number>): string =>
    template.replace(/\{(\w+)\}/g, (placeholder, paramName: string) => (paramName in params ? String(params[paramName]) : placeholder));
