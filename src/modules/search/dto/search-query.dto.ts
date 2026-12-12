import {ApiProperty} from '@nestjs/swagger';
import {Type} from 'class-transformer';
import {IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength} from 'class-validator';
import {PlainText} from '../../../common/security/sanitize.util.js';

export class SearchQueryDto
{
    @PlainText()
    @IsString()
    @MinLength(2, {message: 'Escribe al menos 2 letras'})
    @MaxLength(80)
    @ApiProperty({description: 'Texto a buscar (nombre, marca, SKU o referencia)', example: 'filtro aceite spark'})
    term: string;

    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(48)
    @IsOptional()
    @ApiProperty({description: 'Máximo de resultados', required: false})
    limit?: number;
}
