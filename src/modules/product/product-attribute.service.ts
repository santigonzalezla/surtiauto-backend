import {Injectable} from '@nestjs/common';
import {Prisma} from '../../../generated/prisma/client.js';
import {PrismaService} from '../prisma/prisma.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {normalizeAttributeValue} from '../category/attribute-value.util.js';
import type {AttributeValueInputDto} from './dto/product-relations.dto.js';

type TransactionClient = Prisma.TransactionClient;

// Valida y guarda los valores de los atributos de categoría de un producto.
@Injectable()
export class ProductAttributeService
{
    constructor(private readonly prisma: PrismaService) {}

    // Reemplaza todos los valores del producto. Un valor vacío significa "sin valor".
    async replaceValues(transaction: TransactionClient, productId: string, categoryId: string, attributeInputs: AttributeValueInputDto[]): Promise<void>
    {
        const categoryAttributes = await transaction.categoryAttribute.findMany({where: {categoryId}});
        const attributeById      = new Map(categoryAttributes.map(categoryAttribute => [categoryAttribute.id, categoryAttribute]));

        const valueRows = attributeInputs
            .filter(attributeInput => attributeInput.value.trim() !== '')
            .map(attributeInput =>
            {
                const categoryAttribute = attributeById.get(attributeInput.categoryAttributeId);
                if (!categoryAttribute) throw new BusinessException(ErrorCode.ATTR_001);

                const normalizedValue = normalizeAttributeValue(categoryAttribute, attributeInput.value);
                if (!normalizedValue) throw new BusinessException(ErrorCode.ATTR_002, {attribute: categoryAttribute.name});

                return {productId, categoryAttributeId: categoryAttribute.id, ...normalizedValue};
            });

        await transaction.productAttributeValue.deleteMany({where: {productId}});
        if (valueRows.length > 0) await transaction.productAttributeValue.createMany({data: valueRows});
    }

    // Al cambiar de categoría, los valores de la categoría anterior ya no aplican
    async removeValuesOutsideCategory(transaction: TransactionClient, productId: string, categoryId: string): Promise<void>
    {
        await transaction.productAttributeValue.deleteMany({where: {productId, categoryAttribute: {categoryId: {not: categoryId}}}});
    }

    // Un producto publicado debe tener todos los atributos obligatorios de su categoría
    async assertRequiredComplete(transaction: TransactionClient, productId: string, categoryId: string): Promise<void>
    {
        const missingAttribute = await transaction.categoryAttribute.findFirst({
            where:   {categoryId, isRequired: true, values: {none: {productId}}},
            orderBy: {sortOrder: 'asc'},
            select:  {name: true},
        });

        if (missingAttribute) throw new BusinessException(ErrorCode.ATTR_003, {attribute: missingAttribute.name});
    }
}
