import {Body, Controller, HttpCode, HttpStatus, Post, Req} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {Throttle} from '@nestjs/throttler';
import type {Request} from 'express';
import {Public} from '../auth/decorators/public.decorator.js';
import {ConsentService} from './consent.service.js';
import {CreateConsentDto} from './dto/create-consent.dto.js';

@ApiTags('Consent')
@Controller('consent')
export class ConsentController
{
    constructor(private readonly consentService: ConsentService) {}

    @Public()
    @Post()
    @HttpCode(HttpStatus.CREATED)
    @Throttle({default: {limit: 10, ttl: 60_000}})
    @ApiOperation({summary: 'Registrar la decisión del banner de cookies'})
    async record(@Body() dto: CreateConsentDto, @Req() request: Request)
    {
        return this.consentService.record(dto, request);
    }
}
