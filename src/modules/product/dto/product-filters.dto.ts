import {ApiProperty} from '@nestjs/swagger';
import {Transform, Type} from 'class-transformer';
import {IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength} from 'class-validator';
import {PlainText} from '../../../common/security/sanitize.util.js';
import {ProductStatus} from '../entities/product.entity.js';

export const PRODUCT_SORTS = ['recommended', 'price-asc', 'price-desc', 'newest', 'name'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

const toBoolean = ({value}: {value: unknown}) => value === 'true' || value === true;

export class ProductFiltersDto
{
    // Búsqueda tolerante a errores de tipeo (pg_trgm): se combina con el resto de filtros
    @PlainText()
    @IsString()
    @MinLength(2, {message: 'Escribe al menos 2 letras'})
    @MaxLength(80)
    @IsOptional()
    @ApiProperty({description: 'Texto a buscar (nombre, marca, SKU o referencia)', required: false, example: 'filtro aceite spark'})
    search?: string;

    @PlainText()
    @IsString()
    @MaxLength(100)
    @IsOptional()
    @ApiProperty({description: 'Slug de la categoría', required: false, example: 'filtros-de-aceite'})
    category?: string;

    // Una o varias marcas separadas por coma: "Michelin,Pirelli"
    @PlainText()
    @IsString()
    @MaxLength(300)
    @IsOptional()
    @ApiProperty({description: 'Marcas del repuesto, separadas por coma', required: false, example: 'Michelin,Pirelli'})
    brand?: string;

    @Type(() => Number)
    @IsInt()
    @Min(0)
    @Max(1_000_000_000)
    @IsOptional()
    @ApiProperty({description: 'Precio base mínimo en COP', required: false})
    minPrice?: number;

    @Type(() => Number)
    @IsInt()
    @Min(0)
    @Max(1_000_000_000)
    @IsOptional()
    @ApiProperty({description: 'Precio base máximo en COP', required: false})
    maxPrice?: number;

    // Filtro por vehículo: "¿le sirve a mi carro?"
    @PlainText()
    @IsString()
    @MaxLength(40)
    @IsOptional()
    @ApiProperty({description: 'Marca del vehículo', required: false, example: 'Chevrolet'})
    make?: string;

    @PlainText()
    @IsString()
    @MaxLength(60)
    @IsOptional()
    @ApiProperty({description: 'Modelo del vehículo', required: false, example: 'Spark GT'})
    model?: string;

    @Type(() => Number)
    @IsInt()
    @Min(1950)
    @Max(2100)
    @IsOptional()
    @ApiProperty({description: 'Año del vehículo', required: false})
    year?: number;

    // Atributos de la categoría: "ancho:185,rin:15" (keys de GET category/:slug/filters)
    @IsString()
    @MaxLength(300)
    @IsOptional()
    @ApiProperty({description: 'Filtros por atributos de la categoría', required: false, example: 'ancho:185,rin:15'})
    attributes?: string;

    @Transform(toBoolean)
    @IsBoolean()
    @IsOptional()
    @ApiProperty({description: 'Solo productos con unidades disponibles', required: false})
    inStock?: boolean;

    @Transform(toBoolean)
    @IsBoolean()
    @IsOptional()
    @ApiProperty({description: 'Solo productos con escalas de precio por volumen', required: false})
    hasVolumePrice?: boolean;

    @IsIn(PRODUCT_SORTS)
    @IsOptional()
    @ApiProperty({description: 'Orden de los resultados', enum: PRODUCT_SORTS, required: false})
    sort?: ProductSort;

    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(500)
    @IsOptional()
    @ApiProperty({description: 'Número de página', required: false, minimum: 1})
    page?: number;

    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    @IsOptional()
    @ApiProperty({description: 'Resultados por página', required: false, minimum: 1, maximum: 100})
    limit?: number;
}

export class AdminProductFiltersDto extends ProductFiltersDto
{
    // search (heredado) en el panel busca por "contiene" en nombre, SKU o referencia: ver buildAdminWhere
    @IsEnum(ProductStatus)
    @IsOptional()
    @ApiProperty({description: 'Estado', enum: ProductStatus, required: false})
    status?: ProductStatus;

    @Transform(toBoolean)
    @IsBoolean()
    @IsOptional()
    @ApiProperty({description: 'Ver la papelera', required: false})
    inTrash?: boolean;

    @Transform(toBoolean)
    @IsBoolean()
    @IsOptional()
    @ApiProperty({description: 'Solo productos agotados (stock 0)', required: false})
    outOfStock?: boolean;
}
