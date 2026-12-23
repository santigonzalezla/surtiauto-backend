import {Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post} from '@nestjs/common';
import {ApiOperation, ApiTags} from '@nestjs/swagger';
import {UserService} from './user.service.js';
import {CreateUserDto} from './dto/create-user.dto.js';
import {UpdateUserDto} from './dto/update-user.dto.js';
import {Roles} from '../auth/decorators/roles.decorator.js';
import {CurrentUser} from '../auth/decorators/current-user.decorator.js';
import {ApiErrorCodes} from '../../common/docs/api-error-codes.decorator.js';
import {ErrorCode} from '../../common/exceptions/error-codes.js';
import {UserRole} from './entities/user.entity.js';

// Gestión del equipo del panel: solo ADMIN
@ApiTags('User')
@Roles(UserRole.ADMIN)
@Controller('user')
export class UserController
{
    constructor(private readonly userService: UserService) {}

    @Get()
    @ApiOperation({summary: 'Listar usuarios del panel (administradores y editores)'})
    async findAll()
    {
        return this.userService.findAll();
    }

    @Post()
    @ApiOperation({summary: 'Crear un usuario del panel'})
    @ApiErrorCodes(ErrorCode.DATA_002, ErrorCode.VAL_001)
    async create(@Body() dto: CreateUserDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.userService.create(dto, actorUserId);
    }

    @Post(':id/invitation')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Reenviar la invitación (enlace nuevo; el anterior deja de servir)'})
    @ApiErrorCodes(ErrorCode.USER_001, ErrorCode.USER_003, ErrorCode.VAL_001)
    async resendInvitation(@Param('id', ParseUUIDPipe) userId: string, @CurrentUser('userId') actorUserId: string)
    {
        return this.userService.resendInvitation(userId, actorUserId);
    }

    @Patch(':id')
    @ApiOperation({summary: 'Editar un usuario del panel (rol, datos, acceso o contraseña)'})
    @ApiErrorCodes(ErrorCode.USER_001, ErrorCode.USER_002, ErrorCode.VAL_001)
    async update(@Param('id', ParseUUIDPipe) userId: string, @Body() dto: UpdateUserDto, @CurrentUser('userId') actorUserId: string)
    {
        return this.userService.update(userId, dto, actorUserId);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({summary: 'Eliminar un usuario del panel (borrado suave y cierre de sesiones)'})
    @ApiErrorCodes(ErrorCode.USER_001, ErrorCode.USER_002)
    async remove(@Param('id', ParseUUIDPipe) userId: string, @CurrentUser('userId') actorUserId: string)
    {
        return this.userService.remove(userId, actorUserId);
    }
}
