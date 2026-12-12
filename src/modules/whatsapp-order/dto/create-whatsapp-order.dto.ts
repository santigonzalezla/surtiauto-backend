import {ApiProperty} from '@nestjs/swagger';
import {IsOptional, IsString, Matches, MaxLength} from 'class-validator';
import {PlainText} from '../../../common/security/sanitize.util.js';
import {QuoteOrderDto} from './order-item.dto.js';

export class CreateWhatsAppOrderDto extends QuoteOrderDto
{
    @PlainText()
    @IsString()
    @MaxLength(80)
    @IsOptional()
    @ApiProperty({description: 'Nombre del cliente', required: false})
    customerName?: string;

    @PlainText()
    @IsString()
    @MaxLength(300)
    @IsOptional()
    @ApiProperty({description: 'Nota para el vendedor (ciudad, placa, horario)', required: false})
    customerNote?: string;

    // Solo llega si el cliente aceptó cookies de analítica
    @Matches(/^\d{5,20}\.\d{5,20}$/)
    @IsOptional()
    @ApiProperty({description: 'client_id de GA4 (cookie _ga)', required: false, example: '1234567890.1712345678'})
    gaClientId?: string;
}
