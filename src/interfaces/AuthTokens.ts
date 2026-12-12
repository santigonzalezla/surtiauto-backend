// Par de tokens de una sesión: el access va en el body, el refresh solo en la cookie httpOnly
export interface AuthTokens
{
    accessToken:      string;
    refreshToken:     string;
    refreshExpiresAt: Date;
}
