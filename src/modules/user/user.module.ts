import {Module} from '@nestjs/common';
import {UserController} from './user.controller.js';
import {UserService} from './user.service.js';
import {UserInvitationController} from './user-invitation.controller.js';
import {UserInvitationService} from './user-invitation.service.js';

@Module({
    controllers: [UserController, UserInvitationController],
    providers:   [UserService, UserInvitationService],
})
export class UserModule {}
