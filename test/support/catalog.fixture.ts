import type {TestApp} from './test-app.js';
import {bearer} from './auth.helper.js';
import {uniqueSuffix} from './http.helper.js';

export async function findCategoryId(testApp: TestApp, slug: string): Promise<string>
{
    const category = await testApp.prisma.category.findUniqueOrThrow({where: {slug}, select: {id: true}});
    return category.id;
}

export async function findAttributeIds(testApp: TestApp, categorySlug: string): Promise<Record<string, string>>
{
    const attributes = await testApp.prisma.categoryAttribute.findMany({where: {category: {slug: categorySlug}}, select: {id: true, key: true}});
    return Object.fromEntries(attributes.map(attribute => [attribute.key, attribute.id]));
}

export function buildProductPayload(categoryId: string, overrides: Record<string, unknown> = {}): Record<string, unknown>
{
    const suffix = uniqueSuffix();
    return {
        categoryId,
        name:             `Producto de prueba ${suffix}`,
        sku:              `TEST-${suffix}`,
        brand:            'Marca Prueba',
        shortDescription: 'Producto creado por la suite e2e para verificar el catálogo.',
        basePrice:        20_000,
        stock:            10,
        ...overrides,
    };
}

// Producto en borrador creado por la API del panel (con todas sus validaciones)
export async function createDraftProduct(testApp: TestApp, accessToken: string, categoryId: string, overrides: Record<string, unknown> = {}): Promise<{id: string; slug: string}>
{
    const response = await testApp.api()
        .post('/api/admin/product')
        .set('Authorization', bearer(accessToken))
        .send(buildProductPayload(categoryId, overrides));

    if (response.status !== 201) throw new Error(`No se pudo crear el producto: ${response.status} ${JSON.stringify(response.body)}`);
    return {id: response.body.id, slug: response.body.slug};
}

// Sin R2 no se pueden subir imágenes por la API: se inserta la fila directamente
export async function attachImage(testApp: TestApp, productId: string): Promise<void>
{
    await testApp.prisma.productImage.create({data: {productId, url: '/img/productos/prueba.webp', alt: 'Imagen de prueba', width: 800, height: 800}});
}

// Producto publicado y listo para vender: borrador + imagen + publicar por la API
export async function createPublishedProduct(testApp: TestApp, accessToken: string, categoryId: string, overrides: Record<string, unknown> = {}): Promise<{id: string; slug: string}>
{
    const product = await createDraftProduct(testApp, accessToken, categoryId, overrides);
    await attachImage(testApp, product.id);

    const response = await testApp.api()
        .patch(`/api/admin/product/${product.id}`)
        .set('Authorization', bearer(accessToken))
        .send({status: 'PUBLISHED'});

    if (response.status !== 200) throw new Error(`No se pudo publicar el producto: ${response.status} ${JSON.stringify(response.body)}`);
    return {id: product.id, slug: response.body.slug};
}
