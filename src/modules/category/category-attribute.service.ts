import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {RevalidationService} from '../../utils/revalidation/revalidation.service.js';
import {slugify} from '../../common/utils/slug.util.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {isPrismaKnownError} from '../../common/utils/prisma-error.util.js';
import {CreateCategoryAttributeDto} from './dto/create-category-attribute.dto.js';
import {UpdateCategoryAttributeDto} from './dto/update-category-attribute.dto.js';
import {ProductStatus} from '../product/entities/product.entity.js';
import {AttributeType, type CategoryAttributeEntity} from './entities/category-attribute.entity.js';
import type {CategoryFilter} from '../../interfaces/AttributeValue.js';

// Atributos propios de cada categoría (ej. Llantas → ancho, perfil, rin).
// Los productos de la categoría los heredan; el valor de cada uno vive en ProductAttributeValue.
@Injectable()
export class CategoryAttributeService
{
    private readonly logger = new Logger(CategoryAttributeService.name);

    constructor(
        private readonly prisma:              PrismaService,
        private readonly auditLogService:     AuditLogService,
        private readonly revalidationService: RevalidationService,
    ) {}

    async findByCategory(categoryId: string): Promise<CategoryAttributeEntity[]>
    {
        try
        {
            await this.assertCategoryExists(categoryId);
            return await this.prisma.categoryAttribute.findMany({where: {categoryId}, orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]});
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`findByCategory → failed categoryId=${categoryId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Filtros de la tienda: atributos filtrables con los valores que de verdad tienen los productos publicados
    async findPublicFilters(categorySlug: string): Promise<CategoryFilter[]>
    {
        try
        {
            const filterableAttributes = await this.prisma.categoryAttribute.findMany({
                where:   {isFilterable: true, category: {slug: categorySlug, isActive: true, deletedAt: null}},
                orderBy: [{sortOrder: 'asc'}, {name: 'asc'}],
                include: {
                    values: {
                        where:    {product: {status: ProductStatus.PUBLISHED, deletedAt: null}},
                        select:   {value: true, numberValue: true},
                        distinct: ['value'],
                    },
                },
            });

            return filterableAttributes
                .filter(categoryAttribute => categoryAttribute.values.length > 0)
                .map(categoryAttribute => ({
                    key:    categoryAttribute.key,
                    name:   categoryAttribute.name,
                    type:   categoryAttribute.type,
                    unit:   categoryAttribute.unit,
                    values: this.sortFilterValues(categoryAttribute.type, categoryAttribute.values),
                }));
        }
        catch (error)
        {
            this.logger.error(`findPublicFilters → failed slug=${categorySlug}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async create(categoryId: string, dto: CreateCategoryAttributeDto, actorUserId: string): Promise<CategoryAttributeEntity>
    {
        try
        {
            await this.assertCategoryExists(categoryId);
            this.assertOptionsMatchType(dto.type, dto.options);

            const categoryAttribute = await this.prisma.categoryAttribute.create({
                data: {
                    categoryId,
                    name:         dto.name,
                    key:          slugify(dto.name),
                    type:         dto.type,
                    unit:         dto.unit,
                    options:      dto.type === AttributeType.SELECT ? dto.options : [],
                    isRequired:   dto.isRequired,
                    isFilterable: dto.isFilterable,
                    sortOrder:    dto.sortOrder,
                },
            });

            await this.auditLogService.record(actorUserId, 'category-attribute.create', 'CategoryAttributeEntity', categoryAttribute.id, {categoryId});
            this.logger.log(`create → success id=${categoryAttribute.id} categoryId=${categoryId}`);
            return categoryAttribute;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            if (isPrismaKnownError(error)) throw error;   // P2002: ya existe un atributo con ese nombre → DATA_002
            this.logger.error(`create → failed categoryId=${categoryId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // La key no cambia al renombrar: los filtros ya compartidos en URLs siguen funcionando
    async update(categoryId: string, attributeId: string, dto: UpdateCategoryAttributeDto, actorUserId: string): Promise<CategoryAttributeEntity>
    {
        try
        {
            const currentAttribute = await this.findAttribute(categoryId, attributeId);
            if (dto.options) this.assertOptionsMatchType(currentAttribute.type, dto.options);

            const categoryAttribute = await this.prisma.categoryAttribute.update({where: {id: attributeId}, data: dto});

            await this.auditLogService.record(actorUserId, 'category-attribute.update', 'CategoryAttributeEntity', attributeId, {fields: Object.keys(dto)});
            this.revalidationService.revalidate(['products']);
            this.logger.log(`update → success id=${attributeId}`);
            return categoryAttribute;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`update → failed id=${attributeId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Borra el atributo y, en cascada, el valor que tenía cada producto
    async remove(categoryId: string, attributeId: string, actorUserId: string): Promise<{message: string}>
    {
        try
        {
            await this.findAttribute(categoryId, attributeId);
            await this.prisma.categoryAttribute.delete({where: {id: attributeId}});

            await this.auditLogService.record(actorUserId, 'category-attribute.remove', 'CategoryAttributeEntity', attributeId, {categoryId});
            this.revalidationService.revalidate(['products']);
            this.logger.log(`remove → success id=${attributeId}`);
            return {message: 'Atributo eliminado correctamente.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`remove → failed id=${attributeId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── HELPERS ─────────────────────────────────────────────────────────────────

    private async assertCategoryExists(categoryId: string): Promise<void>
    {
        const category = await this.prisma.category.findFirst({where: {id: categoryId, deletedAt: null}, select: {id: true}});
        if (!category) throw new BusinessException(ErrorCode.CAT_001);
    }

    private async findAttribute(categoryId: string, attributeId: string): Promise<CategoryAttributeEntity>
    {
        const categoryAttribute = await this.prisma.categoryAttribute.findFirst({where: {id: attributeId, categoryId}});
        if (!categoryAttribute) throw new BusinessException(ErrorCode.ATTR_004);
        return categoryAttribute;
    }

    // Un SELECT necesita al menos 2 opciones
    private assertOptionsMatchType(type: AttributeType, options: string[] | undefined): void
    {
        if (type === AttributeType.SELECT && (options?.length ?? 0) < 2)
            throw new BusinessException(ErrorCode.VAL_001, {}, [{field: 'options', messages: ['Agrega al menos 2 opciones']}]);
    }

    private sortFilterValues(type: AttributeType, values: {value: string; numberValue: unknown}[]): string[]
    {
        if (type === AttributeType.NUMBER)
            return [...values].sort((firstValue, secondValue) => Number(firstValue.numberValue) - Number(secondValue.numberValue)).map(attributeValue => attributeValue.value);

        return values.map(attributeValue => attributeValue.value).sort((firstValue, secondValue) => firstValue.localeCompare(secondValue, 'es'));
    }
}
