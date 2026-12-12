import {ApiProperty} from '@nestjs/swagger';
import {Type} from 'class-transformer';
import {ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsUUID, Max, ValidateNested} from 'class-validator';

export class OrderItemDto
{
    @IsUUID()
    @ApiProperty({description: 'Id del producto'})
    productId: string;

    // Sin @Min: una cantidad menor a 1 responde CART_001 con su mensaje propio
    @IsInt()
    @Max(10_000)
    @ApiProperty({description: 'Unidades', example: 6})
    quantity: number;
}

export class QuoteOrderDto
{
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(50)
    @ValidateNested({each: true})
    @Type(() => OrderItemDto)
    @ApiProperty({description: 'Productos del carrito', type: [OrderItemDto]})
    items: OrderItemDto[];
}
