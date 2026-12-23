import {ApiProperty} from '@nestjs/swagger';
import {IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf} from 'class-validator';
import {SAFE_IMAGE_URL_PATTERN} from '../../../common/utils/image-url.util.js';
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

    // null quita la imagen; si no, una ruta de la tienda ("/img/…") o https
    @ValidateIf((_dto, value) => value !== null && value !== undefined)
    @IsString()
    @Matches(SAFE_IMAGE_URL_PATTERN, {message: 'La imagen debe ser una dirección https o una ruta de la tienda'})
    @MaxLength(500)
    @ApiProperty({description: 'Imagen de la categoría (https o ruta "/img/…"); null la quita', required: false, nullable: true, type: String})
    imageUrl?: string | null;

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
