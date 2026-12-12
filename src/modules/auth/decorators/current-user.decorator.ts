import {createParamDecorator, ExecutionContext} from '@nestjs/common';
import type {LoggedUser} from '../../../interfaces/LoggedUser.js';

// @CurrentUser() → usuario completo · @CurrentUser('userId') → solo ese campo
export const CurrentUser = createParamDecorator(
    (field: keyof LoggedUser | undefined, context: ExecutionContext) =>
    {
        const user = context.switchToHttp().getRequest<{user?: LoggedUser}>().user;
        return field ? user?.[field] : user;
    },
);
