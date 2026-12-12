import {ApiProperty} from '@nestjs/swagger';
import {IsBoolean, IsInt, IsOptional, IsString, IsUrl, Max, MaxLength, Min, MinLength} from 'class-validator';
import {PlainText} from '../../../common/security/sanitize.util.js';

export class CreateCategoryDto
{
    @PlainText()
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    @ApiProperty({description: 'Nombre visible', example: 'Filtros de aceite'})
    name: string;

    @PlainText()
    @IsString()
    @MaxLength(160)
    @IsOptional()
    @ApiProperty({description: 'Descripción corta (meta description)', required: false})
    description?: string;

    @PlainText()
    @IsString()
    @MaxLength(1200)
    @IsOptional()
    @ApiProperty({description: 'Texto de 80 a 150 palabras arriba de la grilla (SEO)', required: false})
    introText?: string;

    @IsUrl({protocols: ['https'], require_protocol: true})
    @MaxLength(500)
    @IsOptional()
    @ApiProperty({description: 'Imagen de la categoría (URL https)', required: false})
    imageUrl?: string;

    @IsInt()
    @Min(0)
    @Max(9999)
    @IsOptional()
    @ApiProperty({description: 'Orden en los menús', required: false})
    sortOrder?: number;

    @IsBoolean()
    @IsOptional()
    @ApiProperty({description: 'Visible en la tienda', required: false})
    isActive?: boolean;
}
