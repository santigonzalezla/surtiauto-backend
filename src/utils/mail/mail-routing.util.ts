// A quién va de verdad un correo. Con MAIL_REDIRECT_TO todo va a esa dirección y el asunto dice para quién era,
// así se prueba con un solo buzón (Resend sin dominio verificado solo entrega al dueño de la cuenta).
export interface MailRoute
{
    to:      string;
    subject: string;
}

export const routeMail = (originalTo: string, subject: string, redirectTo: string): MailRoute =>
    (redirectTo ? {to: redirectTo, subject: `[para ${originalTo}] ${subject}`} : {to: originalTo, subject});

// Escapa texto del usuario (nombres) antes de meterlo en el HTML del correo
export const escapeHtml = (text: string): string =>
    text.replace(/[&<>"']/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[character] ?? character);
