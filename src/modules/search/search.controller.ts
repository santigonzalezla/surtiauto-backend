import {Controller, Get, Query} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {Throttle} from '@nestjs/throttler';
import {Public} from '../auth/decorators/public.decorator.js';
import {SearchService} from './search.service.js';
import {SearchQueryDto} from './dto/search-query.dto.js';

@ApiTags('Search')
@Controller('search')
export class SearchController
{
    constructor(private readonly searchService: SearchService) {}

    @Public()
    @Get()
    @Throttle({default: {limit: 60, ttl: 60_000}})
    @ApiOperation({summary: 'Buscar productos publicados (tolera tildes y errores de tipeo)'})
    async search(@Query() query: SearchQueryDto)
    {
        return this.searchService.search(query.term, query.limit);
    }
}
