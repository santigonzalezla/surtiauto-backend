import {createTestApp, type TestApp} from './support/test-app.js';
import {expectApiError, uniqueSuffix} from './support/http.helper.js';
import {bearer, loginAs} from './support/auth.helper.js';

// Usa el catálogo del seed: Bosch, Michelin, Pastillas Incolbest...
describe('búsqueda', () =>
{
    let testApp: TestApp;

    beforeAll(async () => { testApp = await createTestApp(); });
    afterAll(async () => { await testApp.close(); });

    const search      = (term: string) => testApp.api().get('/api/search').query({term});
    const resultSkus  = (body: {data: {sku: string}[]}) => body.data.map(productCard => productCard.sku);

    it.each([
        ['bosh', 'FIL-ACE-0051'],
        ['michelan', 'LLA-185-65-15'],
        ['pastias', 'FRE-PAS-7731'],
        ['FRENO SPARK', 'FRE-PAS-7731'],
        ['fil-ace', 'FIL-ACE-0051'],
    ])('"%s" encuentra %s (tolera errores, mayúsculas y tildes)', async (term, expectedSku) =>
    {
        const response = await search(term);

        expect(response.status).toBe(200);
        expect(resultSkus(response.body)).toContain(expectedSku);
    });

    it('una búsqueda sin resultados queda registrada y aparece en el dashboard', async () =>
    {
        // Los términos de corridas anteriores también suman 3 y empatarían en el top 10: se limpian
        await testApp.prisma.searchLog.deleteMany({where: {normalizedTerm: {startsWith: 'zzrepuesto'}}});
        const missingTerm = `zzrepuesto${uniqueSuffix().toLowerCase()}`;
        const responses   = [await search(missingTerm), await search(missingTerm), await search(missingTerm)];

        expect(responses[0].body).toEqual({data: [], total: 0});
        // El registro se guarda sin bloquear la respuesta (fire-and-forget): se espera a que aparezca
        await vi.waitFor(async () =>
            expect(await testApp.prisma.searchLog.count({where: {normalizedTerm: missingTerm, resultCount: 0}})).toBe(3));

        // 3 búsquedas lo ponen en el top 10 del dashboard
        const editorToken = await loginAs(testApp, 'editor');
        const dashboard   = await testApp.api().get('/api/dashboard/summary').set('Authorization', bearer(editorToken));
        expect(dashboard.body.topMissingSearches).toEqual(expect.arrayContaining([{term: missingTerm, count: 3}]));
    });

    it('caracteres especiales de SQL/LIKE no rompen la búsqueda', async () =>
    {
        const response = await search(`%_' OR 1=1 --`);
        expect(response.status).toBe(200);
    });

    it('menos de 2 letras responde VAL_001', async () =>
    {
        expectApiError(await search('a'), 400, 'VAL_001');
    });
});
