import {HttpException, Injectable, Logger} from '@nestjs/common';
import * as argon2 from 'argon2';
import {UserRole} from '../../../generated/prisma/client.js';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {isPrismaKnownError} from '../../common/utils/prisma-error.util.js';
import {CreateUserDto} from './dto/create-user.dto.js';
import {UpdateUserDto} from './dto/update-user.dto.js';

// Nunca se devuelve el hash de la contraseña ni los datos de bloqueo
const SAFE_USER_SELECT = {
    id: true, email: true, firstName: true, lastName: true,
    role: true, isActive: true, lastLoginAt: true, createdAt: true,
} as const;

export type PanelUser = {
    id:          string;
    email:       string;
    firstName:   string;
    lastName:    string;
    role:        UserRole;
    isActive:    boolean;
    lastLoginAt: Date | null;
    createdAt:   Date;
};

@Injectable()
export class UserService
{
    private readonly logger = new Logger(UserService.name);

    constructor(
        private readonly prisma:          PrismaService,
        private readonly auditLogService: AuditLogService,
    ) {}

    async findAll(): Promise<PanelUser[]>
    {
        try
        {
            return await this.prisma.user.findMany({
                where:   {deletedAt: null},
                orderBy: [{role: 'asc'}, {firstName: 'asc'}],
                select:  SAFE_USER_SELECT,
            });
        }
        catch (error)
        {
            this.logger.error('findAll → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async create(dto: CreateUserDto, actorUserId: string): Promise<PanelUser>
    {
        try
        {
            const {password, ...userData} = dto;
            const createdUser = await this.prisma.user.create({
                data:   {...userData, passwordHash: await argon2.hash(password)},
                select: SAFE_USER_SELECT,
            });

            await this.auditLogService.record(actorUserId, 'user.create', 'User', createdUser.id, {role: createdUser.role});
            this.logger.log(`create → success id=${createdUser.id} role=${createdUser.role}`);
            return createdUser;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            if (isPrismaKnownError(error)) throw error;   // P2002 (correo repetido) → DATA_002
            this.logger.error('create → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    async update(userId: string, dto: UpdateUserDto, actorUserId: string): Promise<PanelUser>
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
                data:   {...userData, ...(password && {passwordHash: await argon2.hash(password)})},
                select: SAFE_USER_SELECT,
            });

            // Si cambió la contraseña o se desactivó, se cierran todas sus sesiones
            if (password || dto.isActive === false)
                await this.prisma.refreshToken.updateMany({where: {userId, revokedAt: null}, data: {revokedAt: new Date()}});

            await this.auditLogService.record(actorUserId, 'user.update', 'User', userId, {fields: Object.keys(userData)});
            this.logger.log(`update → success id=${userId}`);
            return updatedUser;
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            if (isPrismaKnownError(error)) throw error;
            this.logger.error(`update → failed id=${userId}`, error as Error);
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
