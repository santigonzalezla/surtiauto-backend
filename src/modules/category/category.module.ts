import {Module} from '@nestjs/common';
import {CategoryController} from './category.controller.js';
import {CategoryAttributeController} from './category-attribute.controller.js';
import {CategoryService} from './category.service.js';
import {CategoryAttributeService} from './category-attribute.service.js';

// CategoryAttributeController va primero: su ruta :slug/filters debe registrarse antes que :slug
@Module({
    controllers: [CategoryAttributeController, CategoryController],
    providers:   [CategoryService, CategoryAttributeService],
})
export class CategoryModule {}
