import {buildArchiveKey, toJsonLines} from './archive-key.util.js';

describe('archive-key.util', () =>
{
    it('arma la ruta con fecha y lote con ceros', () =>
    {
        expect(buildArchiveKey('search-log', new Date('2026-03-05T08:00:00Z'), 7)).toBe('logs/search-log/2026/03/05-007.jsonl.gz');
    });

    it('serializa una fila por línea', () =>
    {
        expect(toJsonLines([{id: 'a'}, {id: 'b'}])).toBe('{"id":"a"}\n{"id":"b"}\n');
    });
});
