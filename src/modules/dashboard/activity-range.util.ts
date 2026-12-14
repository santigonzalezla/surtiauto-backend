// Colombia no tiene horario de verano: el día comercial empieza a las 05:00 UTC
const BOGOTA_OFFSET_MS = 5 * 3_600_000;
const DAY_MS           = 86_400_000;

export interface ActivityRange
{
    start:         Date;
    end:           Date;
    previousStart: Date;
}

// Día en Bogotá (aaaa-mm-dd) de un instante: agrupa los pedidos por día como los ve Pablo
export const toBogotaDayKey = (instant: Date): string =>
    new Date(instant.getTime() - BOGOTA_OFFSET_MS).toISOString().slice(0, 10);

// Los últimos `days` días calendario contando hoy, y el periodo igual de largo justo antes
export const buildActivityRange = (days: number, now: Date): ActivityRange =>
{
    const startOfToday = Date.parse(`${toBogotaDayKey(now)}T00:00:00Z`) + BOGOTA_OFFSET_MS;
    const start        = startOfToday - (days - 1) * DAY_MS;
    return {start: new Date(start), end: now, previousStart: new Date(start - days * DAY_MS)};
};

// Una entrada por día del rango, aunque no haya pedidos, para que la gráfica no salte días
export const listDayKeys = (range: ActivityRange): string[] =>
{
    const dayKeys: string[] = [];
    for (let instant = range.start.getTime(); instant <= range.end.getTime(); instant += DAY_MS)
        dayKeys.push(toBogotaDayKey(new Date(instant)));
    return dayKeys;
};
