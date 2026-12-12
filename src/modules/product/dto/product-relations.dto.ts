import {ApiProperty} from '@nestjs/swagger';
import {IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength} from 'class-validator';
import {PlainText} from '../../../common/security/sanitize.util.js';

// ─── PIEZAS ANIDADAS DEL PRODUCTO ──────────────────────────────────────────────
// Al guardar, cada lista reemplaza la anterior completa (más simple que editar fila por fila).

export const MAX_COP_PRICE = 99_999_999;

export class PriceTierInputDto
{
    @IsInt()
    @Min(2)
    @Max(10_000)
    @ApiProperty({description: 'Desde cuántas unidades aplica', example: 6})
    minQuantity: number;

    @IsInt()
    @Min(1)
    @Max(MAX_COP_PRICE)
    @ApiProperty({description: 'Precio por unidad en COP, sin decimales', example: 10500})
    unitPrice: number;
}

// Valor del producto para un atributo de su categoría. Siempre texto: el backend lo valida según el tipo.
export class AttributeValueInputDto
{
    @IsUUID()
    @ApiProperty({description: 'Id del atributo de la categoría'})
    categoryAttributeId: string;

    @PlainText()
    @IsString()
    @MaxLength(120)
    @ApiProperty({description: 'Valor (número, opción, sí/no o texto según el tipo)', example: '185'})
    value: string;
}

export class FitmentInputDto
{
    @PlainText()
    @IsString()
    @MinLength(2)
    @MaxLength(40)
    @ApiProperty({description: 'Marca del vehículo', example: 'Chevrolet'})
    make: string;

    @PlainText()
    @IsString()
    @MinLength(1)
    @MaxLength(60)
    @ApiProperty({description: 'Modelo', example: 'Spark GT'})
    model: string;

    @IsInt()
    @Min(1950)
    @Max(2100)
    @ApiProperty({description: 'Año desde', example: 2011})
    yearFrom: number;

    @IsInt()
    @Min(1950)
    @Max(2100)
    @ApiProperty({description: 'Año hasta (igual o mayor que yearFrom)', example: 2020})
    yearTo: number;

    @PlainText()
    @IsString()
    @MaxLength(40)
    @IsOptional()
    @ApiProperty({description: 'Motor', example: '1.2L', required: false})
    engine?: string;

    @PlainText()
    @IsString()
    @MaxLength(40)
    @IsOptional()
    @ApiProperty({description: 'Posición', example: 'Delantera', required: false})
    position?: string;
}

export class FaqInputDto
{
    @PlainText()
    @IsString()
    @MinLength(5)
    @MaxLength(200)
    @ApiProperty({description: 'Pregunta'})
    question: string;

    @PlainText()
    @IsString()
    @MinLength(2)
    @MaxLength(1000)
    @ApiProperty({description: 'Respuesta'})
    answer: string;
}
