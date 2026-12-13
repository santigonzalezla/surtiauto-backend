import {Injectable, Logger} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {PRODUCT_CARD_INCLUDE, toProductCard} from '../product/product.mapper.js';
import {escapeLikePattern, normalizeSearchTerm} from './search-term.util.js';
import {sql} from '../prisma/prisma.types.js';
import type {SearchResult} from '../../interfaces/SearchResult.js';

const DEFAULT_RESULT_LIMIT      = 24;
// word_similarity compara el término contra la mejor palabra del texto: "bosh" → "bosch" da 0,6
const WORD_SIMILARITY_THRESHOLD = 0.5;

// Búsqueda con pg_trgm + unaccent: tolera errores de tipeo ("bosh" encuentra Bosch) y tildes.
// Cada búsqueda queda en SearchLog: las que no tienen resultados dicen qué productos faltan.
@Injectable()
export class SearchService
{
    private readonly logger = new Logger(SearchService.name);

    constructor(private readonly prisma: PrismaService) {}

    async search(searchTerm: string, limit = DEFAULT_RESULT_LIMIT): Promise<SearchResult>
    {
        try
        {
            const normalizedTerm = normalizeSearchTerm(searchTerm);
            const matchingIds    = await this.findRankedProductIds(normalizedTerm, limit);

            const products    = await this.prisma.product.findMany({where: {id: {in: matchingIds}}, include: PRODUCT_CARD_INCLUDE});
            const productById = new Map(products.map(product => [product.id, product]));
            const rankedCards = matchingIds.flatMap(productId => (productById.has(productId) ? [toProductCard(productById.get(productId)!)] : []));

            void this.recordSearch(searchTerm, normalizedTerm, rankedCards.length);
            return {data: rankedCards, total: rankedCards.length};
        }
        catch (error)
        {
            this.logger.error('search → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // IDs ordenados por relevancia. También los usa el catálogo para combinar la búsqueda con los filtros.
    // $queryRaw con template: los valores viajan como parámetros, nunca interpolados en el SQL
    async findRankedProductIds(normalizedTerm: string, limit: number): Promise<string[]>
    {
        const containsPattern = `%${escapeLikePattern(normalizedTerm)}%`;

        const matchingRows = await this.prisma.$queryRaw<{id: string}[]>(sql`
            SELECT product."UID_PRODUCT" AS id
            FROM "PRODUCT" product
            JOIN "CATEGORY" category ON category."UID_CATEGORY" = product."UID_CATEGORY"
            WHERE product."STR_STATUS_PRODUCT" = 'PUBLISHED'
              AND product."DTM_DELETED_AT_PRODUCT" IS NULL
              AND category."BOOL_IS_ACTIVE_CATEGORY" = true
              AND category."DTM_DELETED_AT_CATEGORY" IS NULL
              AND (
                    word_similarity(${normalizedTerm}, f_unaccent(lower(product."STR_NAME_PRODUCT"))) >= ${WORD_SIMILARITY_THRESHOLD}
                 OR word_similarity(${normalizedTerm}, f_unaccent(lower(product."STR_BRAND_PRODUCT"))) >= ${WORD_SIMILARITY_THRESHOLD}
                 OR f_unaccent(lower(product."STR_NAME_PRODUCT")) LIKE ${containsPattern}
                 OR f_unaccent(lower(product."STR_BRAND_PRODUCT")) LIKE ${containsPattern}
                 OR lower(product."STR_SKU_PRODUCT") LIKE ${containsPattern}
                 OR lower(coalesce(product."STR_REFERENCE_PRODUCT", '')) LIKE ${containsPattern}
              )
            ORDER BY
                (lower(product."STR_SKU_PRODUCT") = ${normalizedTerm} OR lower(coalesce(product."STR_REFERENCE_PRODUCT", '')) = ${normalizedTerm}) DESC,
                GREATEST(
                    word_similarity(${normalizedTerm}, f_unaccent(lower(product."STR_NAME_PRODUCT"))),
                    word_similarity(${normalizedTerm}, f_unaccent(lower(product."STR_BRAND_PRODUCT")))
                ) DESC,
                product."NUM_STOCK_PRODUCT" > 0 DESC
            LIMIT ${limit}
        `);

        return matchingRows.map(matchingRow => matchingRow.id);
    }

    // No debe frenar la respuesta ni hacerla fallar
    async recordSearch(searchTerm: string, normalizedTerm: string, resultCount: number): Promise<void>
    {
        try
        {
            await this.prisma.searchLog.create({data: {searchTerm: searchTerm.slice(0, 80), normalizedTerm, resultCount}});
        }
        catch (error)
        {
            this.logger.warn(`recordSearch → failed: ${String(error)}`);
        }
    }
}
