import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {RevalidationService} from '../../utils/revalidation/revalidation.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {PRODUCT_CARD_INCLUDE, toProductCard} from '../product/product.mapper.js';
import {ProductStatus} from '../product/entities/product.entity.js';
import {CreateSectionDto} from './dto/create-section.dto.js';
import {UpdateSectionDto} from './dto/update-section.dto.js';
import {ReorderSectionsDto} from './dto/reorder-sections.dto.js';
import {RulePreviewDto} from './dto/rule-preview.dto.js';
import {SectionType, type SectionEntity, type SectionWithProductsEntity} from './entities/section.entity.js';
import {buildRuleOrderBy, buildRuleWhere, readSectionRule, type SectionRule} from './section-rule.util.js';
import {sanitizeSectionSettings} from './section-settings.util.js';
import type {SectionRulePreview} from '../../interfaces/SectionRulePreview.js';
import type {InputJsonValue} from '../prisma/prisma.types.js';

const sectionProductsInclude = (onlyPublished: boolean) => ({
    products: {
        orderBy: {sortOrder: 'asc' as const},
        where:   onlyPublished ? {product: {status: ProductStatus.PUBLISHED, deletedAt: null}} : {},
        include: {product: {include: PRODUCT_CARD_INCLUDE}},
    },
});

// Bloques propios de la página: los crea la migración, existen una vez y no cambian de tipo ni se borran
export const BUILTIN_SECTION_TYPES = new Set<SectionType>([SectionType.CATALOG, SectionType.TOP_ORDERED, SectionType.BULK_SHOWCASE, SectionType.CATEGORIES]);

// Se muestran aunque no tengan productos propios (el banner, las medidas y los bloques de la página)
const SECTION_TYPES_WITHOUT_PRODUCTS = new Set<SectionType>([SectionType.BANNER, SectionType.SHOP_BY_SIZE, ...BUILTIN_SECTION_TYPES]);

const PUBLISHED_LIVE = {status: ProductStatus.PUBLISHED, deletedAt: null, category: {isActive: true, deletedAt: null}};

// Bloques del inicio (rieles de productos, ofertas relámpago, kits, banners...)
@Injectable()
export class SectionService
{
    private readonly logger = new Logger(SectionService.name);

    constructor(
        private readonly prisma:              PrismaService,
        private readonly auditLogService:     AuditLogService,
        private readonly revalidationService: RevalidationService,
    ) {}

    // Activas y dentro de su ventana de fechas; las que quedan sin productos publicados no se muestran
    async findPublic(): Promise<SectionWithProductsEntity[]>
    {
        try
        {
            const now      = new Date();
            const sections = await this.prisma.section.findMany({
                where: {
                    isActive:  true,
                    deletedAt: null,
                    AND:       [{OR: [{startsAt: null}, {startsAt: {lte: now}}]}, {OR: [{endsAt: null}, {endsAt: {gt: now}}]}],
                },
                orderBy: {sortOrder: 'asc'},
                include: sectionProductsInclude(true),
            });

            const sectionsWithProducts = await Promise.all(sections.map(section => this.withRuleProducts(this.toSectionWithProducts(section))));
            return sectionsWithProducts.filter(section => SECTION_TYPES_WITHOUT_PRODUCTS.has(section.type) || section.products.length > 0);
        }
        catch (error)
        {
            this.logger.error('findPublic → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async findAll(): Promise<SectionWithProductsEntity[]>
    {
        try
        {
            const sections = await this.prisma.section.findMany({where: {deletedAt: null}, orderBy: {sortOrder: 'asc'}, include: sectionProductsInclude(false)});
            return sections.map(section => this.toSectionWithProducts(section));
        }
        catch (error)
        {
            this.logger.error('findAll → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async create(dto: CreateSectionDto, actorUserId: string): Promise<SectionWithProductsEntity>
    {
        try
        {
            if (BUILTIN_SECTION_TYPES.has(dto.type)) throw new BusinessException(ErrorCode.SECT_002);
            this.assertDateRange(dto.startsAt, dto.endsAt);
            const {productIds, settings, ...sectionData} = dto;
            const lastSection = await this.prisma.section.findFirst({where: {deletedAt: null}, orderBy: {sortOrder: 'desc'}, select: {sortOrder: true}});

            // Sin orden explícito, la sección nueva queda al final del inicio
            const section = await this.prisma.section.create({
                data: {
                    ...sectionData,
                    sortOrder: dto.sortOrder ?? (lastSection?.sortOrder ?? -1) + 1,
                    settings: this.sanitizeSettings(settings),
                    products: {create: (productIds ?? []).map((productId, position) => ({productId, sortOrder: position}))},
                },
            });

            await this.auditLogService.record(actorUserId, 'section.create', 'Section', section.id);
            this.revalidationService.revalidate(['sections']);
            this.logger.log(`create → success id=${section.id}`);
            return this.findOneOrFail(section.id);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error('create → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async update(sectionId: string, dto: UpdateSectionDto, actorUserId: string): Promise<SectionWithProductsEntity>
    {
        try
        {
            const currentSection = await this.findOneOrFail(sectionId);
            const isBuiltin      = BUILTIN_SECTION_TYPES.has(currentSection.type);
            if (dto.type && dto.type !== currentSection.type && (isBuiltin || BUILTIN_SECTION_TYPES.has(dto.type)))
                throw new BusinessException(ErrorCode.SECT_002);
            // El catálogo siempre se ve: es la puerta al resto de la tienda
            if (currentSection.type === SectionType.CATALOG) dto.isActive = true;
            this.assertDateRange(dto.startsAt ?? currentSection.startsAt ?? undefined, dto.endsAt ?? currentSection.endsAt ?? undefined);
            const {productIds, settings, ...sectionData} = dto;

            await this.prisma.$transaction(async transaction =>
            {
                await transaction.section.update({where: {id: sectionId}, data: {...sectionData, ...(settings && {settings: this.sanitizeSettings(settings)})}});
                if (!productIds) return;

                await transaction.sectionProduct.deleteMany({where: {sectionId}});
                await transaction.sectionProduct.createMany({data: productIds.map((productId, position) => ({sectionId, productId, sortOrder: position}))});
            });

            await this.auditLogService.record(actorUserId, 'section.update', 'Section', sectionId, {fields: Object.keys(dto)});
            this.revalidationService.revalidate(['sections']);
            this.logger.log(`update → success id=${sectionId}`);
            return this.findOneOrFail(sectionId);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`update → failed id=${sectionId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async remove(sectionId: string, actorUserId: string): Promise<{message: string}>
    {
        try
        {
            const section = await this.findOneOrFail(sectionId);
            if (BUILTIN_SECTION_TYPES.has(section.type)) throw new BusinessException(ErrorCode.SECT_002);
            await this.prisma.section.update({where: {id: sectionId}, data: {deletedAt: new Date(), isActive: false}});

            await this.auditLogService.record(actorUserId, 'section.remove', 'Section', sectionId);
            this.revalidationService.revalidate(['sections']);
            this.logger.log(`remove → success id=${sectionId}`);
            return {message: 'Sección eliminada.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`remove → failed id=${sectionId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // El orden llega completo (todas las secciones vivas): así nunca quedan posiciones repetidas
    async reorder(dto: ReorderSectionsDto, actorUserId: string): Promise<SectionWithProductsEntity[]>
    {
        try
        {
            const liveSections = await this.prisma.section.findMany({where: {deletedAt: null}, select: {id: true}});
            const liveIds      = new Set(liveSections.map(section => section.id));
            const sentIds      = new Set(dto.sectionIds);
            const isComplete   = sentIds.size === dto.sectionIds.length && sentIds.size === liveIds.size && dto.sectionIds.every(sectionId => liveIds.has(sectionId));
            if (!isComplete) throw new BusinessException(ErrorCode.SECT_003);

            await this.prisma.$transaction(dto.sectionIds.map((sectionId, position) =>
                this.prisma.section.update({where: {id: sectionId}, data: {sortOrder: position}})));

            await this.auditLogService.record(actorUserId, 'section.reorder', 'Section', dto.sectionIds[0]);
            this.revalidationService.revalidate(['sections']);
            this.logger.log(`reorder → success count=${dto.sectionIds.length}`);
            return this.findAll();
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error('reorder → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Lo que traería hoy una regla automática, para el editor del panel
    async previewRule(dto: RulePreviewDto): Promise<SectionRulePreview>
    {
        try
        {
            const {rule, sort, categoryId, limit, stockThreshold} = dto;
            const sectionRule = readSectionRule({source: 'auto', rule, sort, categoryId, limit, stockThreshold})!;
            const where       = {...PUBLISHED_LIVE, ...buildRuleWhere(sectionRule)};
            const [total, products] = await Promise.all([
                this.prisma.product.count({where}),
                this.findRuleProducts(sectionRule),
            ]);
            return {total, products};
        }
        catch (error)
        {
            this.logger.error('previewRule → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── HELPERS ─────────────────────────────────────────────────────────────────

    private async findRuleProducts(sectionRule: SectionRule)
    {
        const products = await this.prisma.product.findMany({
            where:   {...PUBLISHED_LIVE, ...buildRuleWhere(sectionRule)},
            orderBy: buildRuleOrderBy(sectionRule),
            take:    sectionRule.limit,
            include: PRODUCT_CARD_INCLUDE,
        });
        return products.map(toProductCard);
    }

    // Una sección automática cambia sus productos elegidos a mano por los que hoy cumplen su regla
    private async withRuleProducts(section: SectionWithProductsEntity): Promise<SectionWithProductsEntity>
    {
        const sectionRule = readSectionRule(section.settings);
        if (sectionRule) section.products = await this.findRuleProducts(sectionRule);
        return section;
    }

    private async findOneOrFail(sectionId: string): Promise<SectionWithProductsEntity>
    {
        const section = await this.prisma.section.findFirst({where: {id: sectionId, deletedAt: null}, include: sectionProductsInclude(false)});
        if (!section) throw new BusinessException(ErrorCode.SECT_001);
        return this.toSectionWithProducts(section);
    }

    private assertDateRange(startsAt: Date | undefined, endsAt: Date | undefined): void
    {
        if (startsAt && endsAt && endsAt <= startsAt)
            throw new BusinessException(ErrorCode.VAL_001, {}, [{field: 'endsAt', messages: ['La fecha final debe ser posterior a la inicial']}]);
    }

    private sanitizeSettings(settings: Record<string, unknown> | undefined): InputJsonValue | undefined
    {
        return settings ? sanitizeSectionSettings(settings) as InputJsonValue : undefined;
    }

    private toSectionWithProducts(section: SectionEntity & {products: {product: Parameters<typeof toProductCard>[0]}[]}): SectionWithProductsEntity
    {
        const {products: sectionProducts, ...sectionData} = section;
        return {...sectionData, products: sectionProducts.map(sectionProduct => toProductCard(sectionProduct.product))};
    }
}
