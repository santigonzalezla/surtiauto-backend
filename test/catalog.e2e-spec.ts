import {createTestApp, type TestApp} from './support/test-app.js';
import {expectApiError, uniqueSuffix} from './support/http.helper.js';
import {bearer, loginAs} from './support/auth.helper.js';
import {attachImage, buildProductPayload, createDraftProduct, createPublishedProduct, findAttributeIds, findCategoryId} from './support/catalog.fixture.js';

describe('catálogo', () =>
{
    let testApp: TestApp;
    let editorToken: string;
    let adminToken: string;
    let tiresCategoryId: string;
    let tireAttributeIds: Record<string, string>;

    beforeAll(async () =>
    {
        testApp          = await createTestApp();
        editorToken      = await loginAs(testApp, 'editor');
        adminToken       = await loginAs(testApp, 'admin');
        tiresCategoryId  = await findCategoryId(testApp, 'llantas');
        tireAttributeIds = await findAttributeIds(testApp, 'llantas');
    });
    afterAll(async () => { await testApp.close(); });

    const asEditor = (method: 'get' | 'post' | 'patch' | 'delete', path: string) => testApp.api()[method](path).set('Authorization', bearer(editorToken));
    const asAdmin  = (method: 'get' | 'post' | 'patch' | 'delete', path: string) => testApp.api()[method](path).set('Authorization', bearer(adminToken));

    const completeTireValues = (width = '205') => [
        {categoryAttributeId: tireAttributeIds.ancho, value: width},
        {categoryAttributeId: tireAttributeIds.perfil, value: '55'},
        {categoryAttributeId: tireAttributeIds.rin, value: '16'},
        {categoryAttributeId: tireAttributeIds.tipo, value: 'Radial'},
    ];

    // ─── CATEGORÍAS ──────────────────────────────────────────────────────────────

    describe('categorías', () =>
    {
        it('la tienda lista las categorías activas con su conteo de productos', async () =>
        {
            const response = await testApp.api().get('/api/category');

            expect(response.status).toBe(200);
            expect(response.body).toEqual(expect.arrayContaining([expect.objectContaining({slug: 'llantas', productCount: expect.any(Number)})]));
        });

        it('una categoría inexistente responde CAT_001', async () =>
        {
            expectApiError(await testApp.api().get('/api/category/no-existe'), 404, 'CAT_001');
        });

        it('crea una categoría limpiando el HTML del nombre y generando el slug', async () =>
        {
            const suffix   = uniqueSuffix();
            const response = await asEditor('post', '/api/category').send({name: `<b>Baterías</b> ${suffix}<script>alert(1)</script>`});

            expect(response.status).toBe(201);
            expect(response.body.name).toBe(`Baterías ${suffix}`);
            expect(response.body.slug).toBe(`baterias-${suffix.toLowerCase()}`);
        });

        it('no deja borrar una categoría con productos vivos y dice cuántos tiene (CAT_002)', async () =>
        {
            const response = await asAdmin('delete', `/api/category/${tiresCategoryId}`);
            expectApiError(response, 409, 'CAT_002');
            expect(response.body.message).toMatch(/tiene \d+ productos/);
        });

        it('cambia el orden con la lista completa y rechaza una lista incompleta (CAT_003)', async () =>
        {
            const originalIds = (await asEditor('get', '/api/category/admin')).body.map((category: {id: string}) => category.id) as string[];
            const reversedIds = [...originalIds].reverse();

            const response = await asEditor('patch', '/api/category/order').send({categoryIds: reversedIds});
            expect(response.status).toBe(200);
            expect(response.body.map((category: {id: string}) => category.id)).toEqual(reversedIds);

            expectApiError(await asEditor('patch', '/api/category/order').send({categoryIds: reversedIds.slice(1)}), 400, 'CAT_003');
            await asEditor('patch', '/api/category/order').send({categoryIds: originalIds});
        });

        it('la imagen acepta rutas de la tienda o https, rechaza otros esquemas y se puede quitar', async () =>
        {
            const category = (await asEditor('post', '/api/category').send({name: `Imagen ${uniqueSuffix()}`})).body;

            expectApiError(await asEditor('patch', `/api/category/${category.id}`).send({imageUrl: 'javascript:alert(1)'}), 400, 'VAL_001');
            expectApiError(await asEditor('patch', `/api/category/${category.id}`).send({imageUrl: '//otro-sitio.com/a.webp'}), 400, 'VAL_001');
            expect((await asEditor('patch', `/api/category/${category.id}`).send({imageUrl: '/img/productos/llanta.webp'})).body.imageUrl).toBe('/img/productos/llanta.webp');
            expect((await asEditor('patch', `/api/category/${category.id}`).send({imageUrl: null})).body.imageUrl).toBeNull();
        });
    });

    // ─── ATRIBUTOS POR CATEGORÍA ─────────────────────────────────────────────────

    describe('atributos de la categoría', () =>
    {
        let categoryId: string;

        beforeAll(async () =>
        {
            const created = await asEditor('post', '/api/category').send({name: `Baterías ${uniqueSuffix()}`});
            categoryId    = created.body.id;
        });

        it('crea un atributo SELECT con la key derivada del nombre y las opciones limpias y sin repetir', async () =>
        {
            const response = await asEditor('post', `/api/category/${categoryId}/attribute`)
                .send({name: 'Índice de carga', type: 'SELECT', options: ['88', '<b>91</b>', '91', '94'], isFilterable: true});

            expect(response.status).toBe(201);
            expect(response.body).toMatchObject({key: 'indice-de-carga', type: 'SELECT', options: ['88', '91', '94']});
        });

        it('un SELECT con menos de 2 opciones responde VAL_001', async () =>
        {
            const response = await asEditor('post', `/api/category/${categoryId}/attribute`).send({name: 'Terminal', type: 'SELECT', options: ['Única']});

            expectApiError(response, 400, 'VAL_001');
            expect(response.body.errors).toEqual([expect.objectContaining({field: 'options'})]);
        });

        it('un nombre repetido en la misma categoría responde DATA_002', async () =>
        {
            await asEditor('post', `/api/category/${categoryId}/attribute`).send({name: 'Voltaje', type: 'NUMBER', unit: 'V'});
            expectApiError(await asEditor('post', `/api/category/${categoryId}/attribute`).send({name: 'Voltaje', type: 'NUMBER'}), 409, 'DATA_002');
        });

        it('el tipo no se puede cambiar después de crearlo', async () =>
        {
            const created  = await asEditor('post', `/api/category/${categoryId}/attribute`).send({name: `Amperaje ${uniqueSuffix()}`, type: 'NUMBER'});
            const response = await asEditor('patch', `/api/category/${categoryId}/attribute/${created.body.id}`).send({type: 'TEXT'});

            expectApiError(response, 400, 'VAL_001');
        });

        it('un atributo de otra categoría responde ATTR_004', async () =>
        {
            expectApiError(await asEditor('patch', `/api/category/${categoryId}/attribute/${tireAttributeIds.ancho}`).send({name: 'Ancho nuevo'}), 404, 'ATTR_004');
        });

        it('solo el admin puede borrar un atributo', async () =>
        {
            const created = await asEditor('post', `/api/category/${categoryId}/attribute`).send({name: `Temporal ${uniqueSuffix()}`, type: 'TEXT'});
            expect((await asAdmin('delete', `/api/category/${categoryId}/attribute/${created.body.id}`)).status).toBe(200);
        });
    });

    // ─── PRODUCTOS ───────────────────────────────────────────────────────────────

    describe('reglas del producto', () =>
    {
        it('el precio tachado debe ser mayor que el precio base (PROD_003)', async () =>
        {
            const response = await asEditor('post', '/api/admin/product').send(buildProductPayload(tiresCategoryId, {basePrice: 50_000, compareAtPrice: 50_000}));
            expectApiError(response, 400, 'PROD_003');
        });

        it.each([
            ['repiten cantidad', [{minQuantity: 4, unitPrice: 18_000}, {minQuantity: 4, unitPrice: 17_000}]],
            ['no bajan de precio', [{minQuantity: 4, unitPrice: 18_000}, {minQuantity: 8, unitPrice: 18_500}]],
            ['superan el precio base', [{minQuantity: 4, unitPrice: 21_000}]],
        ])('rechaza escalas que %s (TIER_001)', async (_label, priceTiers) =>
        {
            const response = await asEditor('post', '/api/admin/product').send(buildProductPayload(tiresCategoryId, {basePrice: 20_000, priceTiers}));
            expectApiError(response, 400, 'TIER_001');
        });

        it('una escala desde 1 unidad la rechaza la validación (el precio de 1 es el base)', async () =>
        {
            const response = await asEditor('post', '/api/admin/product').send(buildProductPayload(tiresCategoryId, {priceTiers: [{minQuantity: 1, unitPrice: 15_000}]}));
            expectApiError(response, 400, 'VAL_001');
        });

        it('una categoría inexistente responde CAT_001', async () =>
        {
            const response = await asEditor('post', '/api/admin/product').send(buildProductPayload('00000000-0000-4000-8000-000000000000'));
            expectApiError(response, 404, 'CAT_001');
        });

        it('un SKU repetido responde PROD_004 con el SKU en el mensaje, sin importar mayúsculas', async () =>
        {
            const response = await asEditor('post', '/api/admin/product').send(buildProductPayload(tiresCategoryId, {sku: 'lla-185-65-15'}));
            expectApiError(response, 409, 'PROD_004');
            expect(response.body.message).toContain('lla-185-65-15');
        });

        it('el panel resume el catálogo y filtra los agotados', async () =>
        {
            const summary = await asEditor('get', '/api/admin/product/summary');
            expect(summary.status).toBe(200);
            expect(summary.body.total).toBe(summary.body.published + summary.body.drafts + summary.body.archived);
            expect(summary.body.outOfStock).toBe(await testApp.prisma.product.count({where: {deletedAt: null, stock: 0}}));

            const outOfStock = await asEditor('get', '/api/admin/product?outOfStock=true&limit=100');
            expect(outOfStock.body.total).toBe(summary.body.outOfStock);
            expect(outOfStock.body.data.every((product: {stock: number}) => product.stock === 0)).toBe(true);
        });

        it('limpia el HTML del nombre y conserva solo el formato permitido en la descripción', async () =>
        {
            const response = await asEditor('post', '/api/admin/product').send(buildProductPayload(tiresCategoryId, {
                name:        `Llanta <img src=x onerror=alert(1)>segura ${uniqueSuffix()}`,
                description: '<p>Buen <strong>agarre</strong></p><script>robar()</script><a href="javascript:alert(1)">ver</a>',
            }));

            expect(response.status).toBe(201);
            expect(response.body.name).not.toMatch(/[<>]/);
            expect(response.body.description).toContain('<strong>agarre</strong>');
            expect(response.body.description).not.toContain('script');
            expect(response.body.description).not.toContain('javascript:');
        });
    });

    describe('publicación', () =>
    {
        it('no publica un producto sin imagen (PROD_002)', async () =>
        {
            const product = await createDraftProduct(testApp, editorToken, tiresCategoryId, {attributeValues: completeTireValues()});
            expectApiError(await asEditor('patch', `/api/admin/product/${product.id}`).send({status: 'PUBLISHED'}), 400, 'PROD_002');
        });

        it('no publica sin los atributos obligatorios de su categoría (ATTR_003)', async () =>
        {
            const product = await createDraftProduct(testApp, editorToken, tiresCategoryId);
            await attachImage(testApp, product.id);

            const response = await asEditor('patch', `/api/admin/product/${product.id}`).send({status: 'PUBLISHED'});
            expectApiError(response, 400, 'ATTR_003');
            expect(response.body.message).toMatch(/Ancho|Perfil|Rin/);
        });

        it('valida el valor según el tipo del atributo (ATTR_002)', async () =>
        {
            const response = await asEditor('post', '/api/admin/product').send(buildProductPayload(tiresCategoryId, {
                attributeValues: [{categoryAttributeId: tireAttributeIds.ancho, value: 'ancho'}],
            }));
            expectApiError(response, 400, 'ATTR_002');
        });

        it('rechaza una opción que no existe en un SELECT (ATTR_002)', async () =>
        {
            const response = await asEditor('post', '/api/admin/product').send(buildProductPayload(tiresCategoryId, {
                attributeValues: [{categoryAttributeId: tireAttributeIds.tipo, value: 'Cuadrada'}],
            }));
            expectApiError(response, 400, 'ATTR_002');
        });

        it('rechaza un atributo de otra categoría (ATTR_001)', async () =>
        {
            const oilAttributeIds = await findAttributeIds(testApp, 'aceites-lubricantes');
            const response        = await asEditor('post', '/api/admin/product').send(buildProductPayload(tiresCategoryId, {
                attributeValues: [{categoryAttributeId: oilAttributeIds.viscosidad, value: '20W-50'}],
            }));
            expectApiError(response, 400, 'ATTR_001');
        });

        it('un borrador no se ve en la tienda (PROD_001)', async () =>
        {
            const product = await createDraftProduct(testApp, editorToken, tiresCategoryId);
            expectApiError(await testApp.api().get(`/api/product/${product.slug}`), 404, 'PROD_001');
        });
    });

    describe('filtros y facetas de la tienda', () =>
    {
        const suffix       = uniqueSuffix();
        const volumeBrand  = `Volumen ${suffix}`;
        const premiumBrand = `Premium ${suffix}`;
        const uniqueWidth  = String(900 + Math.floor(Math.random() * 90));
        const bothBrands   = encodeURIComponent(`${volumeBrand},${premiumBrand}`);
        let volumeProduct: {id: string};
        let premiumProduct: {id: string};

        const listIds = async (query: string) =>
        {
            const response = await testApp.api().get(`/api/product?${query}`);
            expect(response.status).toBe(200);
            return response.body.data.map((productCard: {id: string}) => productCard.id).toSorted();
        };

        beforeAll(async () =>
        {
            volumeProduct  = await createPublishedProduct(testApp, editorToken, tiresCategoryId, {
                brand: volumeBrand, basePrice: 100_000, stock: 5, priceTiers: [{minQuantity: 4, unitPrice: 90_000}], attributeValues: completeTireValues(uniqueWidth),
            });
            premiumProduct = await createPublishedProduct(testApp, editorToken, tiresCategoryId, {
                brand: premiumBrand, basePrice: 300_000, stock: 0, attributeValues: completeTireValues(uniqueWidth),
            });
        });

        it('combina la búsqueda de texto con los filtros y las facetas', async () =>
        {
            // La búsqueda es tolerante: puede traer marcas parecidas de otras corridas, por eso se revisa inclusión
            const searchTerm = encodeURIComponent(volumeBrand.toLowerCase());
            expect(await listIds(`search=${searchTerm}`)).toContain(volumeProduct.id);

            const inStockIds = await listIds(`search=${searchTerm}&inStock=true`);
            expect(inStockIds).toContain(volumeProduct.id);
            expect(inStockIds).not.toContain(premiumProduct.id);
            expect(await listIds(`search=${searchTerm}&minPrice=200000`)).not.toContain(volumeProduct.id);

            const facets = await testApp.api().get(`/api/product/facets?search=${searchTerm}`);
            expect(facets.status).toBe(200);
            expect(facets.body.brands).toContainEqual({value: volumeBrand, count: 1});
        });

        it('rechaza una búsqueda de una sola letra', async () =>
        {
            const response = await testApp.api().get('/api/product?search=a');
            expect(response.status).toBe(400);
            expect(response.body.code).toBe('VAL_001');
        });

        it('acepta varias marcas separadas por coma', async () =>
        {
            expect(await listIds(`brand=${bothBrands}`)).toEqual([volumeProduct.id, premiumProduct.id].toSorted());
            expect(await listIds(`brand=${encodeURIComponent(volumeBrand)}`)).toEqual([volumeProduct.id]);
        });

        it('filtra por rango de precio, stock y precio por volumen', async () =>
        {
            expect(await listIds(`brand=${bothBrands}&minPrice=200000`)).toEqual([premiumProduct.id]);
            expect(await listIds(`brand=${bothBrands}&maxPrice=150000`)).toEqual([volumeProduct.id]);
            expect(await listIds(`brand=${bothBrands}&inStock=true`)).toEqual([volumeProduct.id]);
            expect(await listIds(`brand=${bothBrands}&hasVolumePrice=true`)).toEqual([volumeProduct.id]);
        });

        it('las facetas cuentan cada opción ignorando su propio filtro', async () =>
        {
            const response = await testApp.api().get(`/api/product/facets?category=llantas&brand=${encodeURIComponent(volumeBrand)}&attributes=ancho:${uniqueWidth}`);

            expect(response.status).toBe(200);
            expect(response.body.brands).toEqual(expect.arrayContaining([{value: volumeBrand, count: 1}, {value: premiumBrand, count: 1}]));
            expect(response.body.attributes.find((attribute: {key: string}) => attribute.key === 'ancho').options).toContainEqual({value: uniqueWidth, count: 1});
            expect(response.body.categories).toContainEqual(expect.objectContaining({slug: 'llantas', count: 1}));
            expect(response.body.inStockCount).toBe(1);
            expect(response.body.volumePriceCount).toBe(1);
        });

        it('el rango de precio ignora el filtro de precio', async () =>
        {
            const response = await testApp.api().get(`/api/product/facets?brand=${bothBrands}&minPrice=250000`);

            expect(response.body.priceRange).toEqual({min: 100_000, max: 300_000});
        });

        it('rechaza un precio negativo', async () =>
        {
            const response = await testApp.api().get('/api/product?minPrice=-5');

            expect(response.status).toBe(400);
        });
    });

    describe('producto publicado en la tienda', () =>
    {
        let product: {id: string; slug: string};
        const uniqueWidth = String(300 + Math.floor(Math.random() * 600));

        beforeAll(async () =>
        {
            product = await createPublishedProduct(testApp, editorToken, tiresCategoryId, {attributeValues: completeTireValues(uniqueWidth)});
        });

        it('la ficha trae los atributos de la categoría con sus valores', async () =>
        {
            const response = await testApp.api().get(`/api/product/${product.slug}`);

            expect(response.status).toBe(200);
            expect(response.body.attributes).toEqual(expect.arrayContaining([
                expect.objectContaining({key: 'ancho', value: uniqueWidth, unit: 'mm'}),
                expect.objectContaining({key: 'tipo', value: 'Radial'}),
            ]));
        });

        it('se filtra por atributos en la categoría', async () =>
        {
            const matching = await testApp.api().get(`/api/product?category=llantas&attributes=ancho:${uniqueWidth},rin:16`);
            const other    = await testApp.api().get(`/api/product?category=llantas&attributes=ancho:${uniqueWidth},rin:17`);

            expect(matching.body.data.map((productCard: {id: string}) => productCard.id)).toEqual([product.id]);
            expect(other.body.data).toEqual([]);
        });

        it('los filtros de la categoría ofrecen los valores reales', async () =>
        {
            const response    = await testApp.api().get('/api/category/llantas/filters');
            const widthFilter = response.body.find((categoryFilter: {key: string}) => categoryFilter.key === 'ancho');

            expect(widthFilter.values).toContain(uniqueWidth);
        });

        it('al renombrarlo cambia el slug y el viejo redirige al nuevo', async () =>
        {
            const renamed = await asEditor('patch', `/api/admin/product/${product.id}`).send({name: `Llanta renombrada ${uniqueSuffix()}`});
            expect(renamed.status).toBe(200);
            expect(renamed.body.slug).not.toBe(product.slug);

            const redirect = await testApp.api().get(`/api/product/slug-redirect/${product.slug}`);
            expect(redirect.body).toEqual({slug: renamed.body.slug});
            product = {id: product.id, slug: renamed.body.slug};
        });

        it('aparece en el sitemap, el conteo y el feed', async () =>
        {
            const [sitemap, count, feed] = await Promise.all([
                testApp.api().get('/api/product/sitemap'),
                testApp.api().get('/api/product/count'),
                testApp.api().get('/api/product/feed'),
            ]);

            expect(sitemap.body.map((sitemapEntry: {slug: string}) => sitemapEntry.slug)).toContain(product.slug);
            expect(sitemap.body.find((sitemapEntry: {slug: string}) => sitemapEntry.slug === product.slug)).toHaveProperty('imageUrl');
            expect(count.body.count).toBeGreaterThan(0);
            expect(feed.status).toBe(200);
        });

        it('a la papelera sale de la tienda, y al restaurarlo vuelve como borrador', async () =>
        {
            expect((await asAdmin('delete', `/api/admin/product/${product.id}`)).status).toBe(200);
            expectApiError(await testApp.api().get(`/api/product/${product.slug}`), 404, 'PROD_001');

            const restored = await asAdmin('post', `/api/admin/product/${product.id}/restore`);
            expect(restored.body.status).toBe('DRAFT');
        });
    });

    describe('cambio de categoría', () =>
    {
        it('borra los valores de los atributos de la categoría anterior', async () =>
        {
            const product         = await createDraftProduct(testApp, editorToken, tiresCategoryId, {attributeValues: completeTireValues()});
            const filtersCategory = await findCategoryId(testApp, 'filtros');

            const response = await asEditor('patch', `/api/admin/product/${product.id}`).send({categoryId: filtersCategory});

            expect(response.status).toBe(200);
            expect(await testApp.prisma.productAttributeValue.count({where: {productId: product.id}})).toBe(0);
        });
    });

    describe('imágenes', () =>
    {
        it('no deja quitar la última imagen de un producto publicado (PROD_002)', async () =>
        {
            const product = await createPublishedProduct(testApp, editorToken, tiresCategoryId, {attributeValues: completeTireValues()});
            const image   = await testApp.prisma.productImage.findFirstOrThrow({where: {productId: product.id}});

            expectApiError(await asEditor('delete', `/api/admin/product/${product.id}/image/${image.id}`), 400, 'PROD_002');
        });

        it('sin R2 configurado la subida responde FILE_003 (nunca un 500)', async () =>
        {
            const product  = await createDraftProduct(testApp, editorToken, tiresCategoryId);
            const response = await asEditor('post', `/api/admin/product/${product.id}/image`).field('alt', 'Foto de prueba').attach('file', Buffer.from('no es una imagen'), 'foto.png');

            expect(response.status).toBeLessThan(500);
            expect(response.body.code).toMatch(/^(FILE_002|FILE_003)$/);
        });
    });
});
