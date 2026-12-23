import {escapeHtml} from '../../utils/mail/mail-routing.util.js';
import type {MailMessage} from '../../utils/mail/mail.service.js';

interface InvitationEmailData
{
    to:          string;
    firstName:   string;
    inviterName: string;
    inviteUrl:   string;
    expiresAt:   Date;
}

const expiryFormatter = new Intl.DateTimeFormat('es-CO', {day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota'});

// Correo de invitación: texto corto, un solo botón y la versión en texto plano (clientes sin HTML).
// Los colores van en línea porque los clientes de correo no leen hojas de estilo.
export const buildInvitationEmail = (data: InvitationEmailData): MailMessage =>
{
    const firstName   = escapeHtml(data.firstName);
    const inviterName = escapeHtml(data.inviterName);
    const expiresText = expiryFormatter.format(data.expiresAt);

    return {
        to:      data.to,
        subject: 'Tu acceso al panel de Surtiauto',
        text:    [
            `Hola, ${data.firstName}:`,
            `${data.inviterName} te invitó al panel de Surtiauto. Crea tu contraseña en este enlace:`,
            data.inviteUrl,
            `El enlace sirve una sola vez y vence el ${expiresText}. Si no esperabas este correo, ignóralo.`,
        ].join('\n\n'),
        html: `<!DOCTYPE html>
<html lang="es"><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Inter,Arial,sans-serif;color:#0b2545">
  <table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px">
    <tr><td>
      <p style="margin:0 0 24px;font-size:20px;font-weight:800">SURTI <span style="color:#ff7a1a">AUTO</span></p>
      <p style="margin:0 0 12px;font-size:16px">Hola, ${firstName}:</p>
      <p style="margin:0 0 24px;font-size:16px;line-height:24px">${inviterName} te invitó al panel de Surtiauto. Crea tu contraseña para empezar.</p>
      <a href="${escapeHtml(data.inviteUrl)}" style="display:inline-block;padding:12px 20px;background:#0b2545;color:#ffffff;border-radius:16px;font-weight:600;text-decoration:none">Crear mi contraseña</a>
      <p style="margin:24px 0 0;font-size:13px;line-height:20px;color:#5c677d">El enlace sirve una sola vez y vence el ${expiresText}. Si no esperabas este correo, ignóralo.</p>
    </td></tr>
  </table>
</body></html>`,
    };
};
