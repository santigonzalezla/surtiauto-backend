import {buildActivityRange, listDayKeys, toBogotaDayKey} from './activity-range.util.js';

describe('activity-range.util', () =>
{
    it('usa el día de Bogotá: las 02:00 UTC todavía son el día anterior', () =>
    {
        expect(toBogotaDayKey(new Date('2026-12-13T02:00:00Z'))).toBe('2026-12-12');
        expect(toBogotaDayKey(new Date('2026-12-13T05:00:00Z'))).toBe('2026-12-13');
    });

    it('el rango de hoy empieza a medianoche de Bogotá', () =>
    {
        const range = buildActivityRange(1, new Date('2026-12-13T15:00:00Z'));
        expect(range.start.toISOString()).toBe('2026-12-13T05:00:00.000Z');
        expect(range.previousStart.toISOString()).toBe('2026-12-12T05:00:00.000Z');
    });

    it('14 días son 14 entradas terminando hoy', () =>
    {
        const dayKeys = listDayKeys(buildActivityRange(14, new Date('2026-12-13T15:00:00Z')));
        expect(dayKeys).toHaveLength(14);
        expect(dayKeys[0]).toBe('2026-11-30');
        expect(dayKeys.at(-1)).toBe('2026-12-13');
    });
});
