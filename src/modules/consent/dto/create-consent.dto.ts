import {ApiProperty} from '@nestjs/swagger';
import {ArrayMaxSize, IsArray, IsIn, IsInt, IsUUID, Max, Min} from 'class-validator';

export const CONSENT_CATEGORIES = ['necessary', 'analytics', 'marketing'] as const;

export class CreateConsentDto
{
    @IsUUID()
    @ApiProperty({description: 'Id anónimo que genera el banner (cookie cc_cookie)'})
    anonymousId: string;

    @IsArray()
    @ArrayMaxSize(CONSENT_CATEGORIES.length)
    @IsIn(CONSENT_CATEGORIES, {each: true})
    @ApiProperty({description: 'Categorías aceptadas', enum: CONSENT_CATEGORIES, isArray: true})
    categories: (typeof CONSENT_CATEGORIES)[number][];

    @IsInt()
    @Min(0)
    @Max(1000)
    @ApiProperty({description: 'Versión de la política que vio el usuario'})
    revision: number;
}
