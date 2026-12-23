import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {RevalidationService} from '../../utils/revalidation/revalidation.service.js';
import {slugify} from '../../common/utils/slug.util.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {isPrismaKnownError} from '../../common/utils/prisma-error.util.js';
import {CreateCategoryDto} from './dto/create-category.dto.js';
import {UpdateCategoryDto} from './dto/update-category.dto.js';
import {ReorderCategoriesDto} from './dto/reorder-categories.dto.js';
import type {CategoryEntity, CategoryWithCountEntity} from './entities/category.entity.js';

@Injectable()
export class CategoryService
{
    private readonly logger = new Logger(CategoryService.name);

    constructor(
        private readonly prisma:              PrismaService,
        private readonly auditLogService:     AuditLogService,
        private readonly revalidationService: RevalidationService,
    ) {}

    // ─── TIENDA ──────────────────────────────────────────────────────────────────

    // Solo categorías activas, con el conteo de productos publicados (el menú oculta las vacías)
    async findPublic(): Promise<CategoryWithCountEntity[]>
    {
        try
        {
            const categories = await this.prisma.category.findMany({
                where:   {isActive: true, deletedAt: null},
                orderBy: [{sortOrder: 'asc'}, {name: 'asc'}],
                include: {_count: {select: {products: {where: {status: 'PUBLISHED', deletedAt: null}}}}},
            });
            return categories.map(({_count: relationCount, ...category}) => ({...category, productCount: relationCount.products}));
        }
        catch (error)
        {
            this.logger.error('findPublic → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async findBySlug(slug: string): Promise<CategoryEntity>
    {
        try
        {
            const category = await this.prisma.category.findFirst({where: {slug, isActive: true, deletedAt: null}});
            if (!category) throw new BusinessException(ErrorCode.CAT_001);
            return category;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`findBySlug → failed slug=${slug}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── PANEL ───────────────────────────────────────────────────────────────────

    async findAll(): Promise<CategoryWithCountEntity[]>
    {
        try
        {
            const categories = await this.prisma.category.findMany({
                where:   {deletedAt: null},
                orderBy: [{sortOrder: 'asc'}, {name: 'asc'}],
                include: {_count: {select: {products: {where: {deletedAt: null}}}}},
            });
            return categories.map(({_count: relationCount, ...category}) => ({...category, productCount: relationCount.products}));
        }
        catch (error)
        {
            this.logger.error('findAll → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async create(dto: CreateCategoryDto, actorUserId: string): Promise<CategoryEntity>
    {
        try
        {
            const category = await this.prisma.category.create({
                data: {
                    name:        dto.name,
                    slug:        slugify(dto.name),
                    description: dto.description,
                    introText:   dto.introText,
                    imageUrl:    dto.imageUrl,
                    sortOrder:   dto.sortOrder,
                    isActive:    dto.isActive,
                },
            });

            await this.auditLogService.record(actorUserId, 'category.create', 'Category', category.id);
            this.revalidationService.revalidate(['categories']);
            this.logger.log(`create → success id=${category.id}`);
            return category;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            if (isPrismaKnownError(error)) throw error;   // P2002: slug repetido → DATA_002
            this.logger.error('create → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // El slug de la categoría no cambia al renombrar: cambiarlo rompería URLs ya indexadas
    async update(categoryId: string, dto: UpdateCategoryDto, actorUserId: string): Promise<CategoryEntity>
    {
        try
        {
            await this.findActiveCategory(categoryId);
            const category = await this.prisma.category.update({where: {id: categoryId}, data: dto});

            await this.auditLogService.record(actorUserId, 'category.update', 'Category', categoryId, {fields: Object.keys(dto)});
            this.revalidationService.revalidate(['categories', 'products']);
            this.logger.log(`update → success id=${categoryId}`);
            return category;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`update → failed id=${categoryId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Arrastrar en el panel manda el orden completo: se valida que estén todas y se guarda en una transacción
    async reorder(dto: ReorderCategoriesDto, actorUserId: string): Promise<CategoryWithCountEntity[]>
    {
        try
        {
            const liveCategories = await this.prisma.category.findMany({where: {deletedAt: null}, select: {id: true}});
            const liveIds        = new Set(liveCategories.map(category => category.id));
            const sentIds        = new Set(dto.categoryIds);
            const isComplete     = sentIds.size === dto.categoryIds.length && sentIds.size === liveIds.size && dto.categoryIds.every(categoryId => liveIds.has(categoryId));
            if (!isComplete) throw new BusinessException(ErrorCode.CAT_003);

            await this.prisma.$transaction(dto.categoryIds.map((categoryId, position) =>
                this.prisma.category.update({where: {id: categoryId}, data: {sortOrder: position}})));

            await this.auditLogService.record(actorUserId, 'category.reorder', 'Category', dto.categoryIds[0]);
            this.revalidationService.revalidate(['categories']);
            this.logger.log(`reorder → success count=${dto.categoryIds.length}`);
            return this.findAll();
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error('reorder → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Borrado suave. Una categoría con productos vivos no se puede borrar (DATA_003).
    async remove(categoryId: string, actorUserId: string): Promise<{message: string}>
    {
        try
        {
            await this.findActiveCategory(categoryId);

            const liveProductCount = await this.prisma.product.count({where: {categoryId, deletedAt: null}});
            if (liveProductCount > 0) throw new BusinessException(ErrorCode.CAT_002, {count: liveProductCount});

            await this.prisma.category.update({where: {id: categoryId}, data: {deletedAt: new Date(), isActive: false}});

            await this.auditLogService.record(actorUserId, 'category.remove', 'Category', categoryId);
            this.revalidationService.revalidate(['categories']);
            this.logger.log(`remove → success id=${categoryId}`);
            return {message: 'Categoría eliminada correctamente.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`remove → failed id=${categoryId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── HELPERS ─────────────────────────────────────────────────────────────────

    private async findActiveCategory(categoryId: string)
    {
        const category = await this.prisma.category.findFirst({where: {id: categoryId, deletedAt: null}, select: {id: true}});
        if (!category) throw new BusinessException(ErrorCode.CAT_001);
        return category;
    }
}
