import type {Prisma, Setting} from '../../../../generated/prisma/client.js';

export class SettingEntity implements Setting
{
    key:       string;
    value:     Prisma.JsonValue;
    updatedAt: Date;
}
