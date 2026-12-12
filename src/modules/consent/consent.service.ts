import {Injectable, Logger} from '@nestjs/common';
import type {Request} from 'express';
import {PrismaService} from '../prisma/prisma.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {toIpPrefix} from '../../common/utils/ip-prefix.util.js';
import {CreateConsentDto} from './dto/create-consent.dto.js';

// Prueba de la autorización del usuario (Ley 1581, art. 17). Se archiva en R2 y se guarda 5 años.
@Injectable()
export class ConsentService
{
    private readonly logger = new Logger(ConsentService.name);

    constructor(private readonly prisma: PrismaService) {}

    async record(dto: CreateConsentDto, request: Request): Promise<{recorded: true}>
    {
        try
        {
            // necessary siempre está: el banner no permite apagarla
            const categories = [...new Set(['necessary', ...dto.categories])];

            await this.prisma.consentRecord.create({
                data: {
                    anonymousId: dto.anonymousId,
                    categories,
                    revision:    dto.revision,
                    ipPrefix:    toIpPrefix(request.ip),
                    userAgent:   request.headers['user-agent']?.slice(0, 255) ?? null,
                },
            });

            return {recorded: true};
        }
        catch (error)
        {
            this.logger.error('record → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }
}
