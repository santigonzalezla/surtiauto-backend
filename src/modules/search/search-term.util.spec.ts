import {escapeLikePattern, normalizeSearchTerm} from './search-term.util.js';

describe('search-term.util', () =>
{
    it('quita tildes, mayúsculas y espacios de más', () =>
    {
        expect(normalizeSearchTerm('  Filtro ACEITE   Spárk ')).toBe('filtro aceite spark');
    });

    it('escapa los comodines de LIKE', () =>
    {
        expect(escapeLikePattern('100%_off')).toBe('100\\%\\_off');
    });
});
