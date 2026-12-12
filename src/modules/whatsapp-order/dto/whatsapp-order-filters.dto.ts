import {ApiProperty} from '@nestjs/swagger';
import {Type} from 'class-transformer';
import {IsEnum, IsInt, IsOptional, Max, Min} from 'class-validator';
import {WhatsAppOrderStatus} from '../../../../generated/prisma/client.js';

export class WhatsAppOrderFiltersDto
{
    @IsEnum(WhatsAppOrderStatus)
    @IsOptional()
    @ApiProperty({description: 'Estado', enum: WhatsAppOrderStatus, required: false})
    status?: WhatsAppOrderStatus;

    @Type(() => Number)
    @IsInt()
    @Min(1)
    @IsOptional()
    @ApiProperty({required: false, minimum: 1})
    page?: number;

    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    @IsOptional()
    @ApiProperty({required: false, minimum: 1, maximum: 100})
    limit?: number;
}
