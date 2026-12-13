import {Module} from '@nestjs/common';
import {ProductController} from './product.controller.js';
import {ProductAdminController} from './product-admin.controller.js';
import {ProductQueryService} from './product-query.service.js';
import {ProductFacetsService} from './product-facets.service.js';
import {ProductAdminService} from './product-admin.service.js';
import {ProductImageService} from './product-image.service.js';
import {ProductAttributeService} from './product-attribute.service.js';

@Module({
    controllers: [ProductAdminController, ProductController],
    providers:   [ProductQueryService, ProductFacetsService, ProductAdminService, ProductImageService, ProductAttributeService],
})
export class ProductModule {}
