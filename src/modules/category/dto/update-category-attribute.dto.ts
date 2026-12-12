import {OmitType, PartialType} from '@nestjs/swagger';
import {CreateCategoryAttributeDto} from './create-category-attribute.dto.js';

// El tipo no se edita: cambiarlo invalidaría los valores que ya tienen los productos
export class UpdateCategoryAttributeDto extends PartialType(OmitType(CreateCategoryAttributeDto, ['type'] as const)) {}
