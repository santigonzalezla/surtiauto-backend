import {ApiProperty, PartialType} from '@nestjs/swagger';
import {IsBoolean, IsOptional} from 'class-validator';
import {CreateUserDto} from './create-user.dto.js';

export class UpdateUserDto extends PartialType(CreateUserDto)
{
    @IsBoolean()
    @IsOptional()
    @ApiProperty({description: 'Acceso al panel activo', required: false})
    isActive?: boolean;
}
