import {ApiProperty} from '@nestjs/swagger';
import {ArrayMaxSize, ArrayMinSize, IsArray, IsUUID} from 'class-validator';

export class ReorderSectionsDto
{
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(100)
    @IsUUID('all', {each: true})
    @ApiProperty({description: 'Todas las secciones del inicio en el orden en que se muestran', type: [String]})
    sectionIds: string[];
}
