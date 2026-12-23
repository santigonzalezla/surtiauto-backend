import {HttpException, Injectable, Logger} from '@nestjs/common';
import * as argon2 from 'argon2';
import {randomBytes} from 'node:crypto';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {isPrismaKnownError} from '../../common/utils/prisma-error.util.js';
import {CreateUserDto} from './dto/create-user.dto.js';
import {UpdateUserDto} from './dto/update-user.dto.js';
import {UserInvitationService} from './user-invitation.service.js';
import {UserRole, type InvitationStatus, type PanelUserEntity} from './entities/user.entity.js';
import type {UserInvitationEntity} from './entities/user-invitation.entity.js';
import type {InvitationDelivery} from '../../interfaces/InvitationDelivery.js';

// Nunca se devuelve el hash de la contraseña ni los datos de bloqueo
const SAFE_USER_SELECT = {
    id: true, email: true, firstName: true, lastName: true,
    role: true, isActive: true, lastLoginAt: true, createdAt: true,
    invitations: {select: {expiresAt: true, usedAt: true}},
} as const;

type SafeUserRecord = Omit<PanelUserEntity, 'invitationStatus'> & {invitations: Pick<UserInvitationEntity, 'expiresAt' | 'usedAt'>[]};

// Estado de la invitación: pendiente si el último enlace sigue vigente; vencida si venció y la persona nunca ingresó
const describeInvitation = (user: SafeUserRecord, now = new Date()): InvitationStatus =>
{
    // Cuenta la última invitación (la que vence más tarde): las anteriores ya no sirven
    const latest = user.invitations.reduce<SafeUserRecord['invitations'][number] | null>(
        (newest, invitation) => (!newest || invitation.expiresAt > newest.expiresAt ? invitation : newest), null);
    if (!latest || latest.usedAt) return null;
    if (latest.expiresAt > now) return 'pending';
    return user.lastLoginAt ? null : 'expired';
};

const toPanelUser = (user: SafeUserRecord): PanelUserEntity =>
{
    const {invitations: _invitations, ...panelUser} = user;
    return {...panelUser, invitationStatus: describeInvitation(user)};
};

@Injectable()
export class UserService
{
    private readonly logger = new Logger(UserService.name);

    constructor(
        private readonly prisma:          PrismaService,
        private readonly auditLogService: AuditLogService,
        private readonly invitationService: UserInvitationService,
    ) {}

    async findAll(): Promise<PanelUserEntity[]>
    {
        try
        {
            const users = await this.prisma.user.findMany({
                where:   {deletedAt: null},
                orderBy: [{role: 'asc'}, {firstName: 'asc'}],
                select:  SAFE_USER_SELECT,
            });
            return users.map(toPanelUser);
        }
        catch (error)
        {
            this.logger.error('findAll → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Sin contraseña se crea con una contraseña imposible de adivinar y se invita por correo
    async create(dto: CreateUserDto, actorUserId: string): Promise<PanelUserEntity & {invitation: InvitationDelivery | null}>
    {
        try
        {
            const {password, ...userData} = dto;
            const createdUser = await this.prisma.user.create({
                data:   {...userData, passwordHash: await argon2.hash(password ?? randomBytes(48).toString('base64url'))},
                select: SAFE_USER_SELECT,
            });

            await this.auditLogService.record(actorUserId, 'user.create', 'User', createdUser.id, {role: createdUser.role, isInvited: !password});
            const invitation = password ? null : await this.invitationService.invite(createdUser, actorUserId);
            this.logger.log(`create → success id=${createdUser.id} role=${createdUser.role}`);
            const panelUser  = toPanelUser({...createdUser, invitations: invitation ? [{expiresAt: invitation.expiresAt, usedAt: null}] : []});
            return Object.assign(panelUser, {invitation});
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            if (isPrismaKnownError(error)) throw error;   // P2002 (correo repetido) → DATA_002
            this.logger.error('create → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async update(userId: string, dto: UpdateUserDto, actorUserId: string): Promise<PanelUserEntity>
    {
        try
        {
            await this.findActiveUser(userId);

            // Quien administra no puede quitarse su propio acceso: el panel nunca queda sin administrador
            const isSelfDemotion = userId === actorUserId && (dto.isActive === false || (dto.role !== undefined && dto.role !== UserRole.ADMIN));
            if (isSelfDemotion) throw new BusinessException(ErrorCode.USER_002);

            const {password, ...userData} = dto;
            const updatedUser = await this.prisma.user.update({
                where:  {id: userId},
                data:   {...userData, ...(password && {passwordHash: await argon2.hash(password), failedLoginCount: 0, lockedUntil: null})},
                select: SAFE_USER_SELECT,
            });

            // Si cambió la contraseña o se desactivó, se cierran todas sus sesiones
            if (password || dto.isActive === false)
                await this.prisma.refreshToken.updateMany({where: {userId, revokedAt: null}, data: {revokedAt: new Date()}});

            await this.auditLogService.record(actorUserId, 'user.update', 'User', userId, {fields: Object.keys(userData)});
            this.logger.log(`update → success id=${userId}`);
            return toPanelUser(updatedUser);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            if (isPrismaKnownError(error)) throw error;
            this.logger.error(`update → failed id=${userId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Reenviar la invitación: solo a quien nunca ha ingresado (a los demás se les restablece la contraseña)
    async resendInvitation(userId: string, actorUserId: string): Promise<InvitationDelivery>
    {
        try
        {
            const user = await this.prisma.user.findFirst({where: {id: userId, deletedAt: null}, select: {id: true, email: true, firstName: true, lastLoginAt: true, isActive: true}});
            if (!user) throw new BusinessException(ErrorCode.USER_001);
            if (user.lastLoginAt) throw new BusinessException(ErrorCode.USER_003);
            if (!user.isActive) throw new BusinessException(ErrorCode.VAL_001, {}, [{field: 'isActive', messages: ['Activa su acceso antes de reenviar la invitación']}]);
            return await this.invitationService.invite(user, actorUserId);
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`resendInvitation → failed id=${userId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async remove(userId: string, actorUserId: string): Promise<{message: string}>
    {
        try
        {
            if (userId === actorUserId) throw new BusinessException(ErrorCode.USER_002);
            await this.findActiveUser(userId);

            await this.prisma.$transaction([
                this.prisma.user.update({where: {id: userId}, data: {deletedAt: new Date(), isActive: false}}),
                this.prisma.refreshToken.updateMany({where: {userId, revokedAt: null}, data: {revokedAt: new Date()}}),
            ]);

            await this.auditLogService.record(actorUserId, 'user.remove', 'User', userId);
            this.logger.log(`remove → success id=${userId}`);
            return {message: 'Usuario eliminado correctamente.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error(`remove → failed id=${userId}`, error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── HELPERS ─────────────────────────────────────────────────────────────────

    private async findActiveUser(userId: string)
    {
        const user = await this.prisma.user.findFirst({where: {id: userId, deletedAt: null}, select: {id: true}});
        if (!user) throw new BusinessException(ErrorCode.USER_001);
        return user;
    }
}
