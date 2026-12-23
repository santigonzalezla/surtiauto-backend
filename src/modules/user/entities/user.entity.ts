import {UserRole, type User} from '../../../../generated/prisma/client.js';

export {UserRole};

export class UserEntity implements User
{
    id:               string;
    numId:            number;
    email:            string;
    passwordHash:     string;
    firstName:        string;
    lastName:         string;
    role:             UserRole;
    isActive:         boolean;
    failedLoginCount: number;
    lockedUntil:      Date | null;
    lastLoginAt:      Date | null;
    deletedAt:        Date | null;
    createdAt:        Date;
    updatedAt:        Date;
}

// pending: tiene un enlace vigente sin usar · expired: nunca ingresó y su enlace venció · null: cuenta activada
export type InvitationStatus = 'pending' | 'expired' | null;

// Lo que ve el panel de usuarios: nunca el hash de la contraseña ni los datos de bloqueo
export class PanelUserEntity implements Pick<UserEntity, 'id' | 'email' | 'firstName' | 'lastName' | 'role' | 'isActive' | 'lastLoginAt' | 'createdAt'>
{
    invitationStatus: InvitationStatus;
    id:          string;
    email:       string;
    firstName:   string;
    lastName:    string;
    role:        UserRole;
    isActive:    boolean;
    lastLoginAt: Date | null;
    createdAt:   Date;
}
