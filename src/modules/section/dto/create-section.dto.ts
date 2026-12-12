import {ApiProperty} from '@nestjs/swagger';
import {Type} from 'class-transformer';
import {ArrayMaxSize, IsArray, IsBoolean, IsDate, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength} from 'class-validator';
import {SectionType} from '../../../../generated/prisma/client.js';
import {PlainText} from '../../../common/security/sanitize.util.js';

export class CreateSectionDto
{
    @IsEnum(SectionType)
    @ApiProperty({description: 'Tipo de bloque del inicio', enum: SectionType})
    type: SectionType;

    @PlainText()
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    @ApiProperty({description: 'Título visible', example: 'Ofertas de la semana'})
    title: string;

    @PlainText()
    @IsString()
    @MaxLength(160)
    @IsOptional()
    @ApiProperty({description: 'Subtítulo', required: false})
    subtitle?: string;

    @IsObject()
    @IsOptional()
    @ApiProperty({description: 'Opciones propias del tipo (imagen del banner, enlace, descuento del kit...)', required: false})
    settings?: Record<string, unknown>;

    @Type(() => Date)
    @IsDate()
    @IsOptional()
    @ApiProperty({description: 'Desde cuándo se muestra', required: false})
    startsAt?: Date;

    // Una cuenta regresiva solo se muestra si hay fecha real de fin
    @Type(() => Date)
    @IsDate()
    @IsOptional()
    @ApiProperty({description: 'Hasta cuándo se muestra', required: false})
    endsAt?: Date;

    @IsInt()
    @Min(0)
    @Max(999)
    @IsOptional()
    @ApiProperty({description: 'Orden en el inicio', required: false})
    sortOrder?: number;

    @IsBoolean()
    @IsOptional()
    @ApiProperty({description: 'Visible', required: false})
    isActive?: boolean;

    @IsArray()
    @ArrayMaxSize(24)
    @IsUUID('all', {each: true})
    @IsOptional()
    @ApiProperty({description: 'Productos en el orden en que se muestran', type: [String], required: false})
    productIds?: string[];
}
