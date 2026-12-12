import {ApiProperty} from '@nestjs/swagger';
import {Type} from 'class-transformer';
import {
    ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import {ProductStatus} from '../../../../generated/prisma/client.js';
import {PlainText, RichText} from '../../../common/security/sanitize.util.js';
import {AttributeValueInputDto, FaqInputDto, FitmentInputDto, MAX_COP_PRICE, PriceTierInputDto} from './product-relations.dto.js';

export class CreateProductDto
{
    @IsUUID()
    @ApiProperty({description: 'Categoría del producto'})
    categoryId: string;

    @PlainText()
    @IsString()
    @MinLength(3)
    @MaxLength(140)
    @ApiProperty({description: 'Nombre visible (va en el title y el H1)', example: 'Filtro de aceite Bosch 0986AF0051'})
    name: string;

    @PlainText()
    @Matches(/^[A-Z0-9][A-Z0-9-]{1,39}$/i, {message: 'El SKU solo admite letras, números y guiones (2 a 40)'})
    @ApiProperty({description: 'Código interno único', example: 'FIL-ACE-0051'})
    sku: string;

    @PlainText()
    @IsString()
    @MaxLength(60)
    @IsOptional()
    @ApiProperty({description: 'Referencia del fabricante (mpn)', required: false})
    reference?: string;

    @Matches(/^\d{8}$|^\d{12,14}$/, {message: 'El GTIN tiene 8, 12, 13 o 14 dígitos'})
    @IsOptional()
    @ApiProperty({description: 'Código de barras (GTIN/EAN)', required: false})
    gtin?: string;

    @PlainText()
    @IsString()
    @MinLength(2)
    @MaxLength(60)
    @ApiProperty({description: 'Marca del repuesto', example: 'Bosch'})
    brand: string;

    @PlainText()
    @IsString()
    @MinLength(20)
    @MaxLength(300)
    @ApiProperty({description: 'Resumen de 1 a 2 frases (meta description y tarjeta)'})
    shortDescription: string;

    @RichText()
    @IsString()
    @MaxLength(20_000)
    @IsOptional()
    @ApiProperty({description: 'Descripción con formato básico (HTML sanitizado)', required: false})
    description?: string;

    @IsEnum(ProductStatus)
    @IsOptional()
    @ApiProperty({description: 'Estado', enum: ProductStatus, required: false})
    status?: ProductStatus;

    @IsInt()
    @Min(1)
    @Max(MAX_COP_PRICE)
    @ApiProperty({description: 'Precio de 1 unidad en COP', example: 12000})
    basePrice: number;

    @IsInt()
    @Min(1)
    @Max(MAX_COP_PRICE)
    @IsOptional()
    @ApiProperty({description: 'Precio antes del descuento (tachado)', required: false})
    compareAtPrice?: number;

    @IsInt()
    @Min(0)
    @Max(1_000_000)
    @ApiProperty({description: 'Unidades disponibles', example: 24})
    stock: number;

    @IsBoolean()
    @IsOptional()
    @ApiProperty({description: 'Destacado en el inicio', required: false})
    isFeatured?: boolean;

    @IsInt()
    @Min(0)
    @Max(9999)
    @IsOptional()
    @ApiProperty({description: 'Orden manual en las listas', required: false})
    sortOrder?: number;

    @IsArray()
    @ArrayMaxSize(6)
    @ValidateNested({each: true})
    @Type(() => PriceTierInputDto)
    @IsOptional()
    @ApiProperty({description: 'Escalas de precio por cantidad', type: [PriceTierInputDto], required: false})
    priceTiers?: PriceTierInputDto[];

    // Si se envía, reemplaza todos los valores. Un valor vacío ("") borra ese atributo del producto.
    @IsArray()
    @ArrayMaxSize(50)
    @ValidateNested({each: true})
    @Type(() => AttributeValueInputDto)
    @IsOptional()
    @ApiProperty({description: 'Valores de los atributos de la categoría', type: [AttributeValueInputDto], required: false})
    attributeValues?: AttributeValueInputDto[];

    @IsArray()
    @ArrayMaxSize(100)
    @ValidateNested({each: true})
    @Type(() => FitmentInputDto)
    @IsOptional()
    @ApiProperty({description: 'Vehículos compatibles', type: [FitmentInputDto], required: false})
    fitments?: FitmentInputDto[];

    @IsArray()
    @ArrayMaxSize(10)
    @ValidateNested({each: true})
    @Type(() => FaqInputDto)
    @IsOptional()
    @ApiProperty({description: 'Preguntas frecuentes visibles en la ficha', type: [FaqInputDto], required: false})
    faqs?: FaqInputDto[];
}
