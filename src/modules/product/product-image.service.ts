import {HttpException, Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {StorageService} from '../../utils/storage/storage.service.js';
import {RevalidationService} from '../../utils/revalidation/revalidation.service.js';
import {uploadProcessedImage} from '../../utils/storage/upload-processed-image.util.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import type {ProductImageEntity} from './entities/product.entity.js';

const MAX_IMAGES_PER_PRODUCT = 12;

@Injectable()
export class ProductImageService
{
    private readonly logger = new Logger(ProductImageService.name);

    constructor(
        private readonly prisma:              PrismaService,
        private readonly storageService:      StorageService,
        private readonly revalidationService: RevalidationService,
    ) {}

    // sharp la convierte a WebP sin metadatos EXIF antes de subirla a R2
    async add(productId: string, file: Express.Multer.File | undefined, alt: string): Promise<ProductImageEntity>
    {
        try
        {
            if (!file) throw new BusinessException(ErrorCode.FILE_002);

            const product = await this.prisma.product.findFirst({where: {id: productId, deletedAt: null}, select: {slug: true, _count: {select: {images: true}}}});
            if (!product) throw new BusinessException(ErrorCode.PROD_001);
            if (product._count.images >= MAX_IMAGES_PER_PRODUCT)
                throw new BusinessException(ErrorCode.VAL_001, {}, [{field: 'file', messages: [`Máximo ${MAX_IMAGES_PER_PRODUCT} imágenes por producto`]}]);

            const uploadedImage = await uploadProcessedImage(this.storageService, file.buffer, ['products', product.slug]);
            const createdImage  = await this.prisma.productImage.create({
                data:   {productId, url: uploadedImage.url, storageKey: uploadedImage.key, alt, width: uploadedImage.width, height: uploadedImage.height, sortOrder: product._count.images},
                select: {id: true, url: true, alt: true, width: true, height: true, sortOrder: true},
            });

            this.revalidationService.revalidate(['products']);
            this.logger.log(`add → success productId=${productId} imageId=${createdImage.id}`);
            return createdImage;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`add → failed productId=${productId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async remove(productId: string, imageId: string): Promise<{message: string}>
    {
        try
        {
            const productImage = await this.prisma.productImage.findFirst({where: {id: imageId, productId}});
            if (!productImage) throw new BusinessException(ErrorCode.DATA_001);

            // Un producto publicado no puede quedarse sin imagen
            const product = await this.prisma.product.findUnique({where: {id: productId}, select: {status: true, _count: {select: {images: true}}}});
            if (product?.status === 'PUBLISHED' && product._count.images <= 1) throw new BusinessException(ErrorCode.PROD_002);

            await this.prisma.productImage.delete({where: {id: imageId}});
            // El archivo en R2 se borra después: si falla, la imagen igual deja de mostrarse
            if (productImage.storageKey) await this.storageService.delete(productImage.storageKey).catch(() => undefined);

            this.revalidationService.revalidate(['products']);
            this.logger.log(`remove → success productId=${productId} imageId=${imageId}`);
            return {message: 'Imagen eliminada.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`remove → failed imageId=${imageId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // La primera imagen es la principal (tarjeta, Open Graph y feeds)
    async reorder(productId: string, imageIds: string[]): Promise<{message: string}>
    {
        try
        {
            const productImages = await this.prisma.productImage.findMany({where: {productId}, select: {id: true}});
            const ownedImageIds = new Set(productImages.map(productImage => productImage.id));

            const isSameSet = imageIds.length === ownedImageIds.size && imageIds.every(imageId => ownedImageIds.has(imageId));
            if (!isSameSet) throw new BusinessException(ErrorCode.VAL_001, {}, [{field: 'imageIds', messages: ['Envía todas las imágenes del producto, sin repetir']}]);

            await this.prisma.$transaction(imageIds.map((imageId, position) =>
                this.prisma.productImage.update({where: {id: imageId}, data: {sortOrder: position}})));

            this.revalidationService.revalidate(['products']);
            this.logger.log(`reorder → success productId=${productId}`);
            return {message: 'Orden actualizado.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`reorder → failed productId=${productId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }
}
