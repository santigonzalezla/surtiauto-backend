import {ApiProperty} from '@nestjs/swagger';
import {Type} from 'class-transformer';
import {IsIn, IsInt, IsOptional, IsUUID, Max, Min} from 'class-validator';
import {MAX_RULE_LIMIT, SECTION_RULES, SECTION_RULE_SORTS, type SectionRuleName, type SectionRuleSort} from '../section-rule.util.js';

// La misma regla que se guarda en los ajustes de una sección automática, para verla antes de guardar
export class RulePreviewDto
{
    @IsIn(SECTION_RULES)
    @ApiProperty({description: 'Qué productos entran', enum: SECTION_RULES})
    rule: SectionRuleName;

    @IsIn(SECTION_RULE_SORTS)
    @IsOptional()
    @ApiProperty({description: 'Orden', enum: SECTION_RULE_SORTS, required: false})
    sort?: SectionRuleSort;

    @IsUUID()
    @IsOptional()
    @ApiProperty({description: 'Solo de esta categoría', required: false})
    categoryId?: string;

    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(MAX_RULE_LIMIT)
    @IsOptional()
    @ApiProperty({description: 'Cuántos se muestran', required: false})
    limit?: number;

    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(50)
    @IsOptional()
    @ApiProperty({description: 'Umbral de stock de "Últimas unidades"', required: false})
    stockThreshold?: number;
}
