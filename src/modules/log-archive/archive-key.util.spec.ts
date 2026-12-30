import {buildArchiveKey, toJsonLines} from './archive-key.util.js';

describe('archive-key.util', () =>
{
    it('arma la ruta con fecha, lote con ceros y un sufijo aleatorio', () =>
    {
        const archiveDate = new Date('2026-03-05T08:00:00Z');
        const archiveKey  = buildArchiveKey('search-log', archiveDate, 7);
        expect(archiveKey).toMatch(/^logs\/search-log\/2026\/03\/05-007-[0-9a-f]{16}\.jsonl\.gz\.enc$/);
        expect(buildArchiveKey('search-log', archiveDate, 7)).not.toBe(archiveKey);
    });

    it('serializa una fila por línea', () =>
    {
        expect(toJsonLines([{id: 'a'}, {id: 'b'}])).toBe('{"id":"a"}\n{"id":"b"}\n');
    });
});
