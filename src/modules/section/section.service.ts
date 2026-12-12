import {HttpException, Injectable, Logger} from '@nestjs/common';
import {Prisma, ProductStatus, type Section} from '../../../generated/prisma/client.js';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {RevalidationService} from '../../utils/revalidation/revalidation.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {stripHtml, trimText} from '../../common/security/sanitize.util.js';
import {PRODUCT_CARD_INCLUDE, toProductCard} from '../product/product.mapper.js';
import type {ProductCardEntity} from '../product/entities/product.entity.js';
import {CreateSectionDto} from './dto/create-section.dto.js';
import {UpdateSectionDto} from './dto/update-section.dto.js';

export type SectionWithProducts = Omit<Section, 'deletedAt'> & {products: ProductCardEntity[]};

const sectionProductsInclude = (onlyPublished: boolean) => ({
    products: {
        orderBy: {sortOrder: 'asc' as const},
        where:   onlyPublished ? {product: {status: ProductStatus.PUBLISHED, deletedAt: null}} : {},
        include: {product: {include: PRODUCT_CARD_INCLUDE}},
    },
});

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
    async findPublic(): Promise<SectionWithProducts[]>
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

            return sections
                .map(section => this.toSectionWithProducts(section))
                .filter(section => section.type === 'BANNER' || section.products.length > 0);
        }
        catch (error)
        {
            this.logger.error('findPublic → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async findAll(): Promise<SectionWithProducts[]>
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

    async create(dto: CreateSectionDto, actorUserId: string): Promise<SectionWithProducts>
    {
        try
        {
            this.assertDateRange(dto.startsAt, dto.endsAt);
            const {productIds, settings, ...sectionData} = dto;

            const section = await this.prisma.section.create({
                data: {
                    ...sectionData,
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

    async update(sectionId: string, dto: UpdateSectionDto, actorUserId: string): Promise<SectionWithProducts>
    {
        try
        {
            const currentSection = await this.findOneOrFail(sectionId);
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
            await this.findOneOrFail(sectionId);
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

    // ─── HELPERS ─────────────────────────────────────────────────────────────────

    private async findOneOrFail(sectionId: string): Promise<SectionWithProducts>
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

    // Solo textos planos, números y booleanos de primer nivel
    private sanitizeSettings(settings: Record<string, unknown> | undefined): Prisma.InputJsonValue | undefined
    {
        if (!settings) return undefined;

        const safeEntries = Object.entries(settings)
            .slice(0, 20)
            .filter(([, settingValue]) => ['string', 'number', 'boolean'].includes(typeof settingValue))
            .map(([settingKey, settingValue]) => [settingKey, typeof settingValue === 'string' ? stripHtml(trimText(settingValue)) : settingValue]);

        return Object.fromEntries(safeEntries) as Prisma.InputJsonValue;
    }

    private toSectionWithProducts(section: Section & {products: {product: Parameters<typeof toProductCard>[0]}[]}): SectionWithProducts
    {
        const {deletedAt: _deletedAt, products: sectionProducts, ...sectionData} = section;
        return {...sectionData, products: sectionProducts.map(sectionProduct => toProductCard(sectionProduct.product))};
    }
}
