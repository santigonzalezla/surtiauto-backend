import {ApiProperty} from '@nestjs/swagger';
import {Type} from 'class-transformer';
import {IsIn, IsOptional} from 'class-validator';

// Rangos del selector del dashboard: Hoy, 7, 14 y 30 días
export const ACTIVITY_RANGES = [1, 7, 14, 30] as const;

export class ActivityFiltersDto
{
    @Type(() => Number)
    @IsIn(ACTIVITY_RANGES)
    @IsOptional()
    @ApiProperty({description: 'Días hacia atrás contando hoy', enum: ACTIVITY_RANGES, required: false, default: 14})
    days?: number;
}
