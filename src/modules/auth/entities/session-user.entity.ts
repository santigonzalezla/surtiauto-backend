import type {UserEntity, UserRole} from '../../user/entities/user.entity.js';

// Perfil de la sesión activa (GET /auth/me)
export class SessionUserEntity implements Pick<UserEntity, 'id' | 'email' | 'firstName' | 'lastName' | 'role'>
{
    id:        string;
    email:     string;
    firstName: string;
    lastName:  string;
    role:      UserRole;
}
