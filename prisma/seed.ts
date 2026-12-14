// Datos iniciales de Surtiauto. Idempotente: se puede correr varias veces (upsert por slug, SKU o key).
// IMPORTANTE: productos, precios e imágenes son DE EJEMPLO; se reemplazan por el catálogo real del cliente.
import 'dotenv/config';
import {PrismaPg} from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import {AttributeType, PrismaClient, ProductStatus, SectionType, UserRole} from '../generated/prisma/client.js';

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
    basePrice: number; compareAtPrice?: number; stock: number; isFeatured?: boolean;
    imageSlug?: string;   // foto de otro producto (los kits de ejemplo reutilizan la de su pieza principal)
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
    {
        sku: 'LLA-205-55-16', slug: 'llanta-michelin-primacy-4-205-55-r16', name: 'Llanta Michelin Primacy 4 205/55 R16 91V', brand: 'Michelin', category: 'llantas',
        shortDescription: 'Llanta de turismo para ciudad y carretera, frena más corto en mojado.',
        basePrice: 365_000, stock: 24, isFeatured: true, imageSlug: 'llanta-185-65-r15-radial',
        priceTiers: [{minQuantity: 4, unitPrice: 299_000}, {minQuantity: 8, unitPrice: 284_000}, {minQuantity: 12, unitPrice: 269_000}],
        attributes: {ancho: '205', perfil: '55', rin: '16', tipo: 'Radial'},
    },
    {
        sku: 'LLA-195-55-15', slug: 'llanta-195-55-r15-radial', name: 'Llanta 195/55 R15 radial', brand: 'Goodyear', category: 'llantas',
        shortDescription: 'Llanta radial con buen agarre en curva, para carros compactos.',
        basePrice: 289_000, stock: 5, imageSlug: 'llanta-185-65-r15-radial',
        priceTiers: [{minQuantity: 4, unitPrice: 265_000}],
        attributes: {ancho: '195', perfil: '55', rin: '15', tipo: 'Radial'},
    },
    // Kits: un producto con su precio y lo que incluye separado por " · " en la descripción corta
    {
        sku: 'KIT-LLA-ALIN', slug: 'kit-4-llantas-alineacion', name: 'Kit 4 llantas + alineación', brand: 'Michelin', category: 'llantas',
        shortDescription: '4 × Michelin Primacy 4 205/55 R16 · Alineación y balanceo · Válvulas nuevas y montaje',
        basePrice: 1_149_000, compareAtPrice: 1_380_000, stock: 6, imageSlug: 'llanta-185-65-r15-radial',
    },
    {
        sku: 'KIT-BAT-INST', slug: 'kit-bateria-instalacion', name: 'Kit batería + instalación', brand: 'MAC', category: 'baterias',
        shortDescription: 'Batería MAC 12V 60Ah · Instalación · Revisión eléctrica',
        basePrice: 409_000, compareAtPrice: 468_000, stock: 10, imageSlug: 'bateria-mac-12v-60ah',
    },
    {
        sku: 'KIT-ACE-CAMB', slug: 'kit-cambio-de-aceite', name: 'Kit cambio de aceite', brand: 'Mobil', category: 'aceites-lubricantes',
        shortDescription: 'Aceite Mobil 20W-50 galón · Filtro de aceite Bosch · Mano de obra',
        basePrice: 189_000, compareAtPrice: 226_000, stock: 15, imageSlug: 'aceite-mobil-super-20w50-galon',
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
        const {category: _categorySlug, priceTiers, fitments, attributes, imageSlug, ...productData} = productSeed;

        const product = await prisma.product.upsert({
            where:  {sku: productSeed.sku},
            update: {},
            create: {
                ...productData,
                categoryId,
                status:     ProductStatus.PUBLISHED,
                priceTiers: {create: priceTiers ?? []},
                fitments:   {create: fitments ?? []},
                images:     {create: [{url: `/img/productos/${imageSlug ?? productSeed.slug}.webp`, alt: productSeed.name, width: 800, height: 800}]},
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

// Los bloques propios de la página los crea la migración; aquí solo se acomodan entre los de ejemplo
const BUILTIN_SECTION_ORDER: Partial<Record<SectionType, number>> = {
    [SectionType.CATALOG]: 4, [SectionType.TOP_ORDERED]: 5, [SectionType.BULK_SHOWCASE]: 7, [SectionType.CATEGORIES]: 10,
};

// Bloques del inicio de ejemplo, uno por tipo. Solo se crean si todavía no hay ninguno.
async function seedSections()
{
    const builtinTypes = Object.keys(BUILTIN_SECTION_ORDER) as SectionType[];
    if (await prisma.section.count({where: {type: {notIn: builtinTypes}}}) > 0) return console.log('Ya hay secciones: se omiten las de ejemplo');

    for (const builtinType of builtinTypes)
        await prisma.section.updateMany({where: {type: builtinType}, data: {sortOrder: BUILTIN_SECTION_ORDER[builtinType]}});

    const productIdBySku = new Map((await prisma.product.findMany({select: {id: true, sku: true}})).map(product => [product.sku, product.id]));
    const toProducts     = (skus: string[]) => ({create: skus.filter(sku => productIdBySku.has(sku)).map((sku, position) => ({productId: productIdBySku.get(sku)!, sortOrder: position}))});
    const flashSaleSkus  = ['LLA-205-55-16', 'RIN-OZR-1605', 'BAT-MAC-1260', 'ACE-MOB-2050'];

    // La oferta relámpago muestra el precio de antes: se pone solo si el producto no lo tenía
    for (const sku of flashSaleSkus)
    {
        const product = await prisma.product.findUnique({where: {sku}});
        if (product && !product.compareAtPrice)
            await prisma.product.update({where: {sku}, data: {compareAtPrice: Math.round(Number(product.basePrice) * 1.25 / 1000) * 1000}});
    }

    await prisma.section.create({data: {type: SectionType.PRODUCT_RAIL, title: 'Ofertas por volumen', subtitle: 'Precio baja con la cantidad', sortOrder: 0,
        products: toProducts(['LLA-205-55-16', 'FIL-ACE-0051', 'BAT-MAC-1260', 'ACE-MOB-2050', 'RIN-OZR-1605', 'LLA-185-65-15'])}});
    await prisma.section.create({data: {type: SectionType.FLASH_SALE, title: 'Precios de remate por 72 horas', sortOrder: 1,
        endsAt: new Date(Date.now() + 72 * 60 * 60 * 1000), settings: {maxPerOrder: 8}, products: toProducts(flashSaleSkus)}});
    await prisma.section.create({data: {type: SectionType.VOLUME_DEAL, title: 'Entre más llevas, menos pagas', sortOrder: 2,
        subtitle: 'Cada producto tiene escalas: al pasar de 4, 8 o 12 unidades el precio por unidad baja solo, sin cupones.',
        products: toProducts(['LLA-205-55-16', 'BAT-MAC-1260', 'RIN-OZR-1605', 'FIL-ACE-0051', 'ACE-MOB-2050'])}});
    await prisma.section.create({data: {type: SectionType.LAST_UNITS, title: 'Cuando se acaban, se acaban', sortOrder: 3,
        products: toProducts(['FRE-PAS-7731', 'LLA-195-55-15', 'RIN-OZR-1605', 'BAT-MAC-1260'])}});
    await prisma.section.create({data: {type: SectionType.KIT, title: 'Todo lo que necesitas, en un solo paquete', sortOrder: 6,
        products: toProducts(['KIT-LLA-ALIN', 'KIT-BAT-INST', 'KIT-ACE-CAMB'])}});
    await prisma.section.create({data: {type: SectionType.SHOP_BY_SIZE, title: '¿Qué medida tiene tu llanta?', sortOrder: 8,
        subtitle: 'Está escrita en el costado de la llanta, por ejemplo 205/55 R16. Toca tu medida y te mostramos lo que le sirve a tu carro.',
        settings: {sizes: ['175/70 R13', '185/65 R15', '195/55 R15', '205/55 R16', '215/60 R17', '225/45 R18']}}});
    await prisma.section.create({data: {type: SectionType.BANNER, title: 'Prepara tu viaje de fin de año', sortOrder: 9,
        subtitle: 'Llantas, baterías y aceite con revisión incluida. Arma tu pedido y lo coordinamos por WhatsApp.',
        settings: {
            badge:        '20 – 31 dic',
            imageUrl:     '/img/productos/llanta-185-65-r15-radial.webp',
            primaryCta:   {label: 'Ver kits de viaje', href: '/buscar?q=kit'},
            secondaryCta: {label: 'Hablar con un asesor', href: 'whatsapp'},
        }}});
}

async function main()
{
    await seedUser('ADMIN', UserRole.ADMIN, 'Administrador');
    await seedUser('EDITOR', UserRole.EDITOR, 'Editor');
    await seedCatalog();
    await seedSections();
    console.log('Seed completado');
}

main()
    .catch(seedError =>
    {
        console.error(seedError);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
