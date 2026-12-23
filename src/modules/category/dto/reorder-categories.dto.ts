import {ApiProperty} from '@nestjs/swagger';
import {ArrayMaxSize, ArrayMinSize, IsArray, IsUUID} from 'class-validator';

export class ReorderCategoriesDto
{
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(200)
    @IsUUID('all', {each: true})
    @ApiProperty({description: 'Todas las categorías en el orden en que se muestran en la tienda', type: [String]})
    categoryIds: string[];
}
