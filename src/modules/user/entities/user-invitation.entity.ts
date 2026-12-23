import type {UserInvitation} from '../../../../generated/prisma/client.js';

export class UserInvitationEntity implements UserInvitation
{
    id:        string;
    userId:    string;
    tokenHash: string;
    expiresAt: Date;
    usedAt:    Date | null;
    createdAt: Date;
}
