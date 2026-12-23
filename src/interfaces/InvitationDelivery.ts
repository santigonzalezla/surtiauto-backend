// Resultado de invitar a alguien al panel. Si el correo no salió (MAIL_DRIVER=log o falla de Resend),
// inviteUrl trae el enlace para que el administrador lo copie; si salió, va null (el enlace solo está en el correo).
export interface InvitationDelivery
{
    isEmailSent: boolean;
    sentTo:      string;
    expiresAt:   Date;
    inviteUrl:   string | null;
}

// Lo que ve la página de activación antes de elegir la contraseña
export interface InvitationPreview
{
    email:     string;
    firstName: string;
}
