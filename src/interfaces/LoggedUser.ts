import type {UserRole} from '../modules/user/entities/user.entity.js';

// Usuario autenticado tal como llega a los controladores (@CurrentUser)
export type LoggedUser = {
    userId: string;
    email:  string;
    role:   UserRole;
};

// Contenido firmado del access token. `sub` es el nombre estándar de JWT para el id del usuario.
export type AccessTokenPayload = {
    sub:   string;
    email: string;
    role:  UserRole;
};

// El refresh token lleva además su id (jti) para verificar una sola fila de RefreshToken
export type RefreshTokenPayload = AccessTokenPayload & {
    jti: string;
};

// Sesión que el refresh guard entrega al controlador
export type RefreshSession = LoggedUser & {
    refreshTokenId: string;
};
