import {Injectable, Logger} from '@nestjs/common';
import {Resend} from 'resend';
import {environmentVariables} from '../../config/index.js';
import {routeMail} from './mail-routing.util.js';

export interface MailMessage
{
    to:      string;
    subject: string;
    html:    string;
    text:    string;
}

export interface MailResult
{
    isDelivered: boolean;   // false en MAIL_DRIVER=log o si Resend falló
    sentTo:      string;    // a quién se mandó de verdad (puede ser MAIL_REDIRECT_TO)
}

// Correos transaccionales. MAIL_DRIVER=log no envía nada: deja una línea en el log, sin el contenido,
// porque los correos llevan enlaces con token. Quien llama decide qué hacer si no se entregó.
@Injectable()
export class MailService
{
    private readonly logger = new Logger(MailService.name);
    private readonly resend: Resend | null;

    constructor()
    {
        const isResend = environmentVariables.mailDriver === 'resend';
        this.resend    = isResend ? new Resend(environmentVariables.resendApiKey) : null;
        if (!isResend) this.logger.warn('MAIL_DRIVER=log: los correos no se envían (el panel muestra los enlaces)');
        if (environmentVariables.mailRedirectTo) this.logger.warn('MAIL_REDIRECT_TO activo: todos los correos van a una sola dirección');
    }

    isSending(): boolean
    {
        return this.resend !== null;
    }

    async send(message: MailMessage): Promise<MailResult>
    {
        const route = routeMail(message.to, message.subject, environmentVariables.mailRedirectTo);

        if (!this.resend)
        {
            this.logger.log(`send → logged (no enviado) subject="${route.subject}"`);
            return {isDelivered: false, sentTo: route.to};
        }

        try
        {
            const {error} = await this.resend.emails.send({from: environmentVariables.resendFrom, to: route.to, subject: route.subject, html: message.html, text: message.text});
            if (error) throw new Error(`${error.name}: ${error.message}`);
            this.logger.log(`send → success subject="${route.subject}"`);
            return {isDelivered: true, sentTo: route.to};
        }
        catch (error)
        {
            // Un correo que no sale no debe tumbar la acción: quien llama ofrece el enlace a mano
            this.logger.error('send → failed', error as Error);
            return {isDelivered: false, sentTo: route.to};
        }
    }
}
