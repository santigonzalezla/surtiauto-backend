import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {RevalidationService} from '../../utils/revalidation/revalidation.service.js';
import {slugify} from '../../common/utils/slug.util.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {isPrismaKnownError} from '../../common/utils/prisma-error.util.js';
import {CreateProductDto} from './dto/create-product.dto.js';
import {UpdateProductDto} from './dto/update-product.dto.js';
import type {FitmentInputDto, PriceTierInputDto} from './dto/product-relations.dto.js';
import {ProductStatus, type ProductDetailEntity} from './entities/product.entity.js';
import {arePriceTiersValid} from './price-tier.util.js';
import {ProductAttributeService} from './product-attribute.service.js';
import {ProductQueryService} from './product-query.service.js';
import type {InputJsonValue, TransactionClient} from '../prisma/prisma.types.js';

// Escritura del catálogo desde el panel. Todo cambio de un producto y sus listas anidadas
// (escalas, compatibilidad, atributos) va en una sola transacción.
@Injectable()
export class ProductAdminService
{
    private readonly logger = new Logger(ProductAdminService.name);

    constructor(
        private readonly prisma:                  PrismaService,
        private readonly productAttributeService: ProductAttributeService,
        private readonly productQueryService:     ProductQueryService,
        private readonly auditLogService:         AuditLogService,
        private readonly revalidationService:     RevalidationService,
    ) {}

    async create(dto: CreateProductDto, actorUserId: string): Promise<ProductDetailEntity>
    {
        try
        {
            this.assertPricing(dto.basePrice, dto.compareAtPrice, dto.priceTiers);
            await this.assertCategoryExists(dto.categoryId);
            await this.assertSkuAvailable(dto.sku);

            const {priceTiers, fitments, attributeValues, faqs, ...productData} = dto;
            const slug = await this.buildUniqueSlug(dto.name, dto.sku);

            const productId = await this.prisma.$transaction(async transaction =>
            {
                const product = await transaction.product.create({data: {...productData, slug, faqs: this.toFaqsJson(faqs)}});

                await this.replacePriceTiers(transaction, product.id, priceTiers ?? []);
                await this.replaceFitments(transaction, product.id, fitments ?? []);
                await this.productAttributeService.replaceValues(transaction, product.id, dto.categoryId, attributeValues ?? []);
                await this.assertPublishable(transaction, product.id, dto.categoryId, product.status);
                return product.id;
            });

            await this.auditLogService.record(actorUserId, 'product.create', 'Product', productId, {sku: dto.sku});
            this.revalidationService.revalidate(['products']);
            this.logger.log(`create → success id=${productId}`);
            return this.productQueryService.findOneAdmin(productId);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            if (isPrismaKnownError(error)) throw error;   // P2002: SKU repetido → DATA_002
            this.logger.error('create → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async update(productId: string, dto: UpdateProductDto, actorUserId: string): Promise<ProductDetailEntity>
    {
        try
        {
            const currentProduct = await this.prisma.product.findFirst({
                where:   {id: productId, deletedAt: null},
                include: {priceTiers: {select: {minQuantity: true, unitPrice: true}}},
            });
            if (!currentProduct) throw new BusinessException(ErrorCode.PROD_001);

            // Las reglas de precio se validan con el resultado final (lo nuevo o lo que ya había)
            const currentTiers = currentProduct.priceTiers.map(priceTier => ({minQuantity: priceTier.minQuantity, unitPrice: Number(priceTier.unitPrice)}));
            this.assertPricing(
                dto.basePrice ?? Number(currentProduct.basePrice),
                dto.compareAtPrice ?? (currentProduct.compareAtPrice === null ? undefined : Number(currentProduct.compareAtPrice)),
                dto.priceTiers ?? currentTiers,
            );

            const categoryId = dto.categoryId ?? currentProduct.categoryId;
            if (dto.categoryId) await this.assertCategoryExists(dto.categoryId);
            if (dto.sku && dto.sku !== currentProduct.sku) await this.assertSkuAvailable(dto.sku, productId);

            const {priceTiers, fitments, attributeValues, faqs, ...productData} = dto;
            const hasNameChanged = dto.name !== undefined && dto.name !== currentProduct.name;
            const newSlug        = hasNameChanged ? await this.buildUniqueSlug(dto.name!, dto.sku ?? currentProduct.sku, productId) : currentProduct.slug;

            await this.prisma.$transaction(async transaction =>
            {
                const updatedProduct = await transaction.product.update({
                    where: {id: productId},
                    data:  {...productData, slug: newSlug, ...(faqs && {faqs: this.toFaqsJson(faqs)})},
                });

                // La URL vieja queda registrada para responder 301 desde la tienda
                if (newSlug !== currentProduct.slug)
                    await transaction.slugHistory.upsert({
                        where:  {oldSlug: currentProduct.slug},
                        create: {productId, oldSlug: currentProduct.slug},
                        update: {productId},
                    });

                if (priceTiers) await this.replacePriceTiers(transaction, productId, priceTiers);
                if (fitments)   await this.replaceFitments(transaction, productId, fitments);
                if (dto.categoryId && dto.categoryId !== currentProduct.categoryId)
                    await this.productAttributeService.removeValuesOutsideCategory(transaction, productId, categoryId);
                if (attributeValues)
                    await this.productAttributeService.replaceValues(transaction, productId, categoryId, attributeValues);

                await this.assertPublishable(transaction, productId, categoryId, updatedProduct.status);
            });

            await this.auditLogService.record(actorUserId, 'product.update', 'Product', productId, {fields: Object.keys(dto)});
            this.revalidationService.revalidate(['products']);
            this.logger.log(`update → success id=${productId}`);
            return this.productQueryService.findOneAdmin(productId);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            if (isPrismaKnownError(error)) throw error;
            this.logger.error(`update → failed id=${productId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // A la papelera (borrado suave): deja de verse en la tienda, se puede restaurar
    async moveToTrash(productId: string, actorUserId: string): Promise<{message: string}>
    {
        try
        {
            const product = await this.prisma.product.findFirst({where: {id: productId, deletedAt: null}, select: {id: true}});
            if (!product) throw new BusinessException(ErrorCode.PROD_001);

            await this.prisma.product.update({where: {id: productId}, data: {deletedAt: new Date()}});

            await this.auditLogService.record(actorUserId, 'product.trash', 'Product', productId);
            this.revalidationService.revalidate(['products', 'sections']);
            this.logger.log(`moveToTrash → success id=${productId}`);
            return {message: 'Producto enviado a la papelera.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`moveToTrash → failed id=${productId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Vuelve como borrador: el equipo revisa antes de publicarlo otra vez
    async restore(productId: string, actorUserId: string): Promise<ProductDetailEntity>
    {
        try
        {
            const product = await this.prisma.product.findFirst({where: {id: productId, deletedAt: {not: null}}, select: {id: true}});
            if (!product) throw new BusinessException(ErrorCode.PROD_001);

            await this.prisma.product.update({where: {id: productId}, data: {deletedAt: null, status: ProductStatus.DRAFT}});

            await this.auditLogService.record(actorUserId, 'product.restore', 'Product', productId);
            this.logger.log(`restore → success id=${productId}`);
            return this.productQueryService.findOneAdmin(productId);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`restore → failed id=${productId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── REGLAS ──────────────────────────────────────────────────────────────────

    private assertPricing(basePrice: number, compareAtPrice: number | undefined, priceTiers: PriceTierInputDto[] | undefined): void
    {
        if (compareAtPrice !== undefined && compareAtPrice <= basePrice) throw new BusinessException(ErrorCode.PROD_003);
        if (priceTiers && !arePriceTiersValid(basePrice, priceTiers))   throw new BusinessException(ErrorCode.TIER_001);
    }

    // Publicar exige al menos una imagen y los atributos obligatorios de la categoría
    private async assertPublishable(transaction: TransactionClient, productId: string, categoryId: string, status: ProductStatus): Promise<void>
    {
        if (status !== ProductStatus.PUBLISHED) return;

        const imageCount = await transaction.productImage.count({where: {productId}});
        if (imageCount === 0) throw new BusinessException(ErrorCode.PROD_002);

        await this.productAttributeService.assertRequiredComplete(transaction, productId, categoryId);
    }

    // El SKU es único también contra la papelera: restaurar no puede chocar con otro producto
    private async assertSkuAvailable(sku: string, ownProductId?: string): Promise<void>
    {
        const productWithSku = await this.prisma.product.findFirst({
            where:  {sku: {equals: sku, mode: 'insensitive'}, ...(ownProductId && {id: {not: ownProductId}})},
            select: {id: true},
        });
        if (productWithSku) throw new BusinessException(ErrorCode.PROD_004, {sku});
    }

    private async assertCategoryExists(categoryId: string): Promise<void>
    {
        const category = await this.prisma.category.findFirst({where: {id: categoryId, deletedAt: null}, select: {id: true}});
        if (!category) throw new BusinessException(ErrorCode.CAT_001);
    }

    // ─── HELPERS ─────────────────────────────────────────────────────────────────

    // Slug del nombre; si ya existe (en productos o en el historial), se le agrega el SKU
    private async buildUniqueSlug(name: string, sku: string, ownProductId?: string): Promise<string>
    {
        const baseSlug = slugify(name);
        const isTaken  = async (candidateSlug: string) =>
        {
            const [productWithSlug, historyWithSlug] = await Promise.all([
                this.prisma.product.findFirst({where: {slug: candidateSlug, ...(ownProductId && {id: {not: ownProductId}})}, select: {id: true}}),
                this.prisma.slugHistory.findFirst({where: {oldSlug: candidateSlug, ...(ownProductId && {productId: {not: ownProductId}})}, select: {id: true}}),
            ]);
            return Boolean(productWithSlug || historyWithSlug);
        };

        return (await isTaken(baseSlug)) ? `${baseSlug}-${slugify(sku)}` : baseSlug;
    }

    private async replacePriceTiers(transaction: TransactionClient, productId: string, priceTiers: PriceTierInputDto[]): Promise<void>
    {
        await transaction.priceTier.deleteMany({where: {productId}});
        if (priceTiers.length > 0) await transaction.priceTier.createMany({data: priceTiers.map(priceTier => ({productId, minQuantity: priceTier.minQuantity, unitPrice: priceTier.unitPrice}))});
    }

    private async replaceFitments(transaction: TransactionClient, productId: string, fitments: FitmentInputDto[]): Promise<void>
    {
        const invalidFitment = fitments.find(fitment => fitment.yearTo < fitment.yearFrom);
        if (invalidFitment)
            throw new BusinessException(ErrorCode.VAL_001, {}, [{field: 'fitments', messages: [`${invalidFitment.make} ${invalidFitment.model}: el año final es menor que el inicial`]}]);

        await transaction.fitment.deleteMany({where: {productId}});
        if (fitments.length > 0) await transaction.fitment.createMany({data: fitments.map(fitment => ({
            productId,
            make:     fitment.make,
            model:    fitment.model,
            yearFrom: fitment.yearFrom,
            yearTo:   fitment.yearTo,
            engine:   fitment.engine,
            position: fitment.position,
        }))});
    }

    private toFaqsJson(faqs: {question: string; answer: string}[] | undefined): InputJsonValue | undefined
    {
        return faqs ? faqs.map(faq => ({question: faq.question, answer: faq.answer})) : undefined;
    }
}
