import {HttpException, Injectable, Logger} from '@nestjs/common';
import {createHash, randomBytes} from 'node:crypto';
import * as argon2 from 'argon2';
import {PrismaService} from '../prisma/prisma.service.js';
import {AuditLogService} from '../audit-log/audit-log.service.js';
import {MailService} from '../../utils/mail/mail.service.js';
import {environmentVariables} from '../../config/index.js';
import {BusinessException} from '../../common/exceptions/business.exception.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {buildInvitationEmail} from './invitation-email.util.js';
import type {InvitationDelivery, InvitationPreview} from '../../interfaces/InvitationDelivery.js';

const INVITATION_HOURS = 72;

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

interface InvitedUser
{
    id:        string;
    email:     string;
    firstName: string;
}

// Invitaciones al panel: enlace de un solo uso (72 h) para que la persona elija su contraseña.
// Se guarda solo el hash del token. Si el correo no sale, el enlace vuelve al administrador para copiarlo.
@Injectable()
export class UserInvitationService
{
    private readonly logger = new Logger(UserInvitationService.name);

    constructor(
        private readonly prisma:          PrismaService,
        private readonly auditLogService: AuditLogService,
        private readonly mailService:     MailService,
    ) {}

    // Crea una invitación nueva (las anteriores sin usar dejan de servir) y manda el correo
    async invite(user: InvitedUser, actorUserId: string): Promise<InvitationDelivery>
    {
        const token     = randomBytes(32).toString('base64url');
        const expiresAt = new Date(Date.now() + INVITATION_HOURS * 3_600_000);
        const inviteUrl = `${environmentVariables.frontendUrl}/admin/activar?token=${token}`;

        await this.prisma.$transaction([
            this.prisma.userInvitation.deleteMany({where: {userId: user.id, usedAt: null}}),
            this.prisma.userInvitation.create({data: {userId: user.id, tokenHash: hashToken(token), expiresAt}}),
        ]);

        const actor = await this.prisma.user.findUnique({where: {id: actorUserId}, select: {firstName: true, lastName: true}});
        const mail  = await this.mailService.send(buildInvitationEmail({
            to:          user.email,
            firstName:   user.firstName,
            inviterName: actor ? `${actor.firstName} ${actor.lastName}` : 'El equipo de Surtiauto',
            inviteUrl,
            expiresAt,
        }));

        await this.auditLogService.record(actorUserId, 'user.invite', 'User', user.id, {isEmailSent: mail.isDelivered});
        this.logger.log(`invite → success id=${user.id} emailSent=${mail.isDelivered}`);
        return {isEmailSent: mail.isDelivered, sentTo: mail.sentTo, expiresAt, inviteUrl: mail.isDelivered ? null : inviteUrl};
    }

    // La página de activación muestra a quién es la invitación antes de pedir la contraseña
    async preview(token: string): Promise<InvitationPreview>
    {
        try
        {
            const invitation = await this.findUsableInvitation(token);
            return {email: invitation.user.email, firstName: invitation.user.firstName};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error('preview → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // Fija la contraseña, gasta el enlace y desbloquea la cuenta (por si tenía intentos fallidos)
    async accept(token: string, password: string): Promise<{message: string}>
    {
        try
        {
            const invitation = await this.findUsableInvitation(token);
            const usedAt     = new Date();

            await this.prisma.$transaction([
                this.prisma.user.update({
                    where: {id: invitation.userId},
                    data:  {passwordHash: await argon2.hash(password), failedLoginCount: 0, lockedUntil: null},
                }),
                this.prisma.userInvitation.updateMany({where: {userId: invitation.userId, usedAt: null}, data: {usedAt}}),
                this.prisma.refreshToken.updateMany({where: {userId: invitation.userId, revokedAt: null}, data: {revokedAt: usedAt}}),
            ]);

            await this.auditLogService.record(invitation.userId, 'user.activate', 'User', invitation.userId);
            this.logger.log(`accept → success id=${invitation.userId}`);
            return {message: 'Listo, ya puedes iniciar sesión con tu contraseña.'};
        }
        catch (error)
        {
            if (error instanceof HttpException) throw error;
            this.logger.error('accept → failed', error as Error);
            throw new BusinessException(ErrorCode.SRV_000);
        }
    }

    // ─── HELPERS ─────────────────────────────────────────────────────────────────

    private async findUsableInvitation(token: string)
    {
        const invitation = await this.prisma.userInvitation.findFirst({
            where:   {tokenHash: hashToken(token), usedAt: null, expiresAt: {gt: new Date()}, user: {deletedAt: null, isActive: true}},
            include: {user: {select: {email: true, firstName: true}}},
        });
        if (!invitation) throw new BusinessException(ErrorCode.INVITE_001);
        return invitation;
    }
}
