import {ApiProperty} from '@nestjs/swagger';
import {ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength} from 'class-validator';
import {Transform} from 'class-transformer';
import {PlainText, stripHtml, trimText} from '../../../common/security/sanitize.util.js';
import {AttributeType} from '../entities/category-attribute.entity.js';

const sanitizeOptions = ({value}: {value: unknown}) =>
    (Array.isArray(value) ? [...new Set(value.map(option => stripHtml(trimText(option))).filter(Boolean))] : value);

export class CreateCategoryAttributeDto
{
    @PlainText()
    @IsString()
    @MinLength(2)
    @MaxLength(60)
    @ApiProperty({description: 'Nombre visible', example: 'Ancho'})
    name: string;

    @IsEnum(AttributeType)
    @ApiProperty({description: 'Tipo de valor (no se puede cambiar después)', enum: AttributeType})
    type: AttributeType;

    @PlainText()
    @IsString()
    @MaxLength(20)
    @IsOptional()
    @ApiProperty({description: 'Unidad', example: 'mm', required: false})
    unit?: string;

    @Transform(sanitizeOptions)
    @IsArray()
    @ArrayMaxSize(50)
    @IsString({each: true})
    @MaxLength(60, {each: true})
    @IsOptional()
    @ApiProperty({description: 'Opciones permitidas (solo para SELECT)', type: [String], required: false})
    options?: string[];

    @IsBoolean()
    @IsOptional()
    @ApiProperty({description: 'Obligatorio para publicar un producto', required: false})
    isRequired?: boolean;

    @IsBoolean()
    @IsOptional()
    @ApiProperty({description: 'Aparece como filtro en la categoría', required: false})
    isFilterable?: boolean;

    @IsInt()
    @Min(0)
    @Max(999)
    @IsOptional()
    @ApiProperty({description: 'Orden en la ficha y en los filtros', required: false})
    sortOrder?: number;
}
