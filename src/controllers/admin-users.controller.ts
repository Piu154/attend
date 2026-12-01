import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { AdminSessionGuard } from '../common/admin-session.guard';
import { AdminUsersService } from '../services/admin-users.service';

import {
  CreateAdminUserDto,
  UpdateAdminUserDto,
  AdminUserStatusDto,
} from '../dto/admin-user.dto';

@Controller('admin-users')
@UseGuards(AdminSessionGuard)
export class AdminUsersController {
  constructor(
    private readonly service: AdminUsersService,
  ) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Post()
  create(
    @Body() dto: CreateAdminUserDto,
    @Req() req: any,
  ) {
    return this.service.create(dto, req);
  }

  @Get(':id')
  getById(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getById(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAdminUserDto,
    @Req() req: any,
  ) {
    return this.service.update(id, dto, req);
  }

  @Patch(':id/status')
  setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUserStatusDto,
    @Req() req: any,
  ) {
    return this.service.setStatus(id, dto.isActive, req);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    return this.service.remove(id, req);
  }
}