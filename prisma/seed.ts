// Datos iniciales de Surtiauto. Idempotente: se puede correr varias veces (upsert por slug, SKU o key).
// IMPORTANTE: productos, precios e imágenes son DE EJEMPLO; se reemplazan por el catálogo real del cliente.
import 'dotenv/config';
import {PrismaPg} from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import {AttributeType, PrismaClient, ProductStatus, UserRole} from '../generated/prisma/client.js';

const prisma = new PrismaClient({adapter: new PrismaPg({connectionString: process.env.DATABASE_URL!})});

// ─── DATOS ─────────────────────────────────────────────────────────────────────

const CATEGORIES = [
    {slug: 'filtros',             name: 'Filtros',               sortOrder: 0},
    {slug: 'aceites-lubricantes', name: 'Aceites y lubricantes', sortOrder: 1},
    {slug: 'frenos',              name: 'Frenos',                sortOrder: 2},
    {slug: 'llantas',             name: 'Llantas',               sortOrder: 3},
    {slug: 'aseo-automotriz',     name: 'Aseo automotriz',       sortOrder: 4},
    {slug: 'baterias',            name: 'Baterías',              sortOrder: 5},
    {slug: 'rines',               name: 'Rines',                 sortOrder: 6},
];

// Atributos propios por categoría: los heredan todos sus productos
const CATEGORY_ATTRIBUTES: Record<string, {key: string; name: string; type: AttributeType; unit?: string; options?: string[]; isRequired?: boolean; isFilterable?: boolean}[]> = {
    'llantas': [
        {key: 'ancho',  name: 'Ancho',  type: AttributeType.NUMBER, unit: 'mm',       isRequired: true, isFilterable: true},
        {key: 'perfil', name: 'Perfil', type: AttributeType.NUMBER, unit: '%',        isRequired: true, isFilterable: true},
        {key: 'rin',    name: 'Rin',    type: AttributeType.NUMBER, unit: 'pulgadas', isRequired: true, isFilterable: true},
        {key: 'tipo',   name: 'Tipo',   type: AttributeType.SELECT, options: ['Radial', 'Convencional'], isFilterable: true},
    ],
    'aceites-lubricantes': [
        {key: 'viscosidad', name: 'Viscosidad', type: AttributeType.SELECT, options: ['5W-30', '10W-30', '10W-40', '20W-50'], isRequired: true, isFilterable: true},
        {key: 'contenido',  name: 'Contenido',  type: AttributeType.NUMBER, unit: 'litros', isFilterable: true},
        {key: 'sintetico',  name: 'Sintético',  type: AttributeType.BOOLEAN, isFilterable: true},
    ],
};

type SeedProduct = {
    sku: string; slug: string; name: string; brand: string; category: string; shortDescription: string;
    basePrice: number; stock: number; isFeatured?: boolean;
    priceTiers?: {minQuantity: number; unitPrice: number}[];
    fitments?: {make: string; model: string; yearFrom: number; yearTo: number; engine?: string}[];
    attributes?: Record<string, string>;
};

const PRODUCTS: SeedProduct[] = [
    {
        sku: 'FIL-ACE-0051', slug: 'filtro-aceite-bosch-0986af0051', name: 'Filtro de aceite Bosch 0986AF0051', brand: 'Bosch', category: 'filtros',
        shortDescription: 'Filtro de aceite de alta eficiencia para motores 1.0 a 1.6 de Chevrolet y Daewoo.',
        basePrice: 18_000, stock: 40, isFeatured: true,
        priceTiers: [{minQuantity: 6, unitPrice: 16_200}, {minQuantity: 12, unitPrice: 15_000}],
        fitments:   [{make: 'Chevrolet', model: 'Spark GT', yearFrom: 2011, yearTo: 2020, engine: '1.2L'}, {make: 'Chevrolet', model: 'Aveo', yearFrom: 2006, yearTo: 2017, engine: '1.6L'}],
    },
    {
        sku: 'ACE-MOB-2050', slug: 'aceite-mobil-super-20w50-galon', name: 'Aceite Mobil Super 20W-50 galón', brand: 'Mobil', category: 'aceites-lubricantes',
        shortDescription: 'Aceite mineral multigrado para motores a gasolina con kilometraje alto.',
        basePrice: 98_000, stock: 18, isFeatured: true,
        priceTiers: [{minQuantity: 4, unitPrice: 92_000}],
        attributes: {viscosidad: '20W-50', contenido: '3.78', sintetico: 'false'},
    },
    {
        sku: 'FRE-PAS-7731', slug: 'pastillas-freno-delanteras-spark', name: 'Pastillas de freno delanteras para Spark', brand: 'Incolbest', category: 'frenos',
        shortDescription: 'Juego de pastillas delanteras semimetálicas, bajo nivel de ruido y polvo.',
        basePrice: 65_000, stock: 3,
        fitments: [{make: 'Chevrolet', model: 'Spark', yearFrom: 2005, yearTo: 2015}],
    },
    {
        sku: 'LLA-185-65-15', slug: 'llanta-185-65-r15-radial', name: 'Llanta 185/65 R15 radial', brand: 'Michelin', category: 'llantas',
        shortDescription: 'Llanta radial para automóvil, buen agarre en piso mojado y bajo consumo.',
        basePrice: 320_000, stock: 16, isFeatured: true,
        priceTiers: [{minQuantity: 4, unitPrice: 299_000}],
        attributes: {ancho: '185', perfil: '65', rin: '15', tipo: 'Radial'},
    },
    {
        sku: 'ASE-SHA-1000', slug: 'shampoo-carro-con-cera-1-litro', name: 'Shampoo para carro con cera 1 litro', brand: 'Simoniz', category: 'aseo-automotriz',
        shortDescription: 'Limpia y deja una capa de brillo protector en una sola pasada.',
        basePrice: 22_000, stock: 0,
        priceTiers: [{minQuantity: 6, unitPrice: 19_500}, {minQuantity: 24, unitPrice: 17_000}],
    },
    {
        sku: 'BAT-MAC-1260', slug: 'bateria-mac-12v-60ah', name: 'Batería MAC 12V 60Ah', brand: 'MAC', category: 'baterias',
        shortDescription: 'Batería libre de mantenimiento para automóviles y camionetas pequeñas, 18 meses de garantía.',
        basePrice: 379_000, stock: 12, isFeatured: true,
        priceTiers: [{minQuantity: 3, unitPrice: 359_000}, {minQuantity: 6, unitPrice: 339_000}],
        fitments:   [{make: 'Chevrolet', model: 'Sail', yearFrom: 2012, yearTo: 2020}, {make: 'Renault', model: 'Logan', yearFrom: 2010, yearTo: 2022}],
    },
    {
        sku: 'RIN-OZR-1605', slug: 'rin-oz-racing-16-5x114', name: 'Rin OZ Racing 16" 5x114 ET40', brand: 'OZ Racing', category: 'rines',
        shortDescription: 'Rin de aleación de 16 pulgadas, patrón 5x114,3 y offset 40, acabado gris diamantado.',
        basePrice: 459_000, stock: 8,
        priceTiers: [{minQuantity: 4, unitPrice: 425_000}, {minQuantity: 8, unitPrice: 409_000}],
    },
];

// ─── SEMBRADO ──────────────────────────────────────────────────────────────────

async function seedUser(prefix: 'ADMIN' | 'EDITOR', role: UserRole, firstName: string)
{
    const email    = process.env[`SEED_${prefix}_EMAIL`]?.toLowerCase();
    const password = process.env[`SEED_${prefix}_PASSWORD`];
    if (!email || !password) return console.warn(`SEED_${prefix}_EMAIL o SEED_${prefix}_PASSWORD vacío: se omite`);

    await prisma.user.upsert({
        where:  {email},
        update: {},
        create: {email, passwordHash: await argon2.hash(password), firstName, lastName: 'Surtiauto', role},
    });
}

async function seedCatalog()
{
    const categoryIdBySlug = new Map<string, string>();
    for (const categorySeed of CATEGORIES)
    {
        const category = await prisma.category.upsert({where: {slug: categorySeed.slug}, update: {}, create: categorySeed});
        categoryIdBySlug.set(category.slug, category.id);

        for (const [position, attributeSeed] of (CATEGORY_ATTRIBUTES[categorySeed.slug] ?? []).entries())
            await prisma.categoryAttribute.upsert({
                where:  {categoryId_key: {categoryId: category.id, key: attributeSeed.key}},
                update: {},
                create: {...attributeSeed, categoryId: category.id, sortOrder: position},
            });
    }

    for (const productSeed of PRODUCTS)
    {
        const categoryId = categoryIdBySlug.get(productSeed.category)!;
        const {category: _categorySlug, priceTiers, fitments, attributes, ...productData} = productSeed;

        const product = await prisma.product.upsert({
            where:  {sku: productSeed.sku},
            update: {},
            create: {
                ...productData,
                categoryId,
                status:     ProductStatus.PUBLISHED,
                priceTiers: {create: priceTiers ?? []},
                fitments:   {create: fitments ?? []},
                images:     {create: [{url: `/img/productos/${productSeed.slug}.webp`, alt: productSeed.name, width: 800, height: 800}]},
            },
        });

        const categoryAttributes = await prisma.categoryAttribute.findMany({where: {categoryId}});
        for (const categoryAttribute of categoryAttributes)
        {
            const rawValue = attributes?.[categoryAttribute.key];
            if (!rawValue) continue;

            const displayValue = categoryAttribute.type === AttributeType.BOOLEAN ? (rawValue === 'true' ? 'Sí' : 'No') : rawValue;
            await prisma.productAttributeValue.upsert({
                where:  {productId_categoryAttributeId: {productId: product.id, categoryAttributeId: categoryAttribute.id}},
                update: {},
                create: {
                    productId:           product.id,
                    categoryAttributeId: categoryAttribute.id,
                    value:               displayValue,
                    numberValue:         categoryAttribute.type === AttributeType.NUMBER ? Number(rawValue) : null,
                },
            });
        }
    }
}

async function main()
{
    await seedUser('ADMIN', UserRole.ADMIN, 'Administrador');
    await seedUser('EDITOR', UserRole.EDITOR, 'Editor');
    await seedCatalog();
    console.log('Seed completado');
}

main()
    .catch(seedError =>
    {
        console.error(seedError);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
