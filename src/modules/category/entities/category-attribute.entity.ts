import {AttributeType, type CategoryAttribute} from '../../../../generated/prisma/client.js';

export {AttributeType};

export class CategoryAttributeEntity implements CategoryAttribute
{
    id:           string;
    categoryId:   string;
    name:         string;
    key:          string;
    type:         AttributeType;
    unit:         string | null;
    options:      string[];
    isRequired:   boolean;
    isFilterable: boolean;
    sortOrder:    number;
    createdAt:    Date;
    updatedAt:    Date;
}
