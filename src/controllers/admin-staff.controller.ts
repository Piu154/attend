import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import { AdminGuard } from '../common/admin.guard';
import { AdminStaffService } from '../services/admin-staff.service';
import { StaffActiveDto } from '../dto/staff.dto';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminStaffController {
  constructor(private svc: AdminStaffService) {}

  // Get employees for a branch.
  @Get('branches/:branchId/staff')
  list(
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ) {
    return this.svc.listForBranch(branchId);
  }

  // Create an employee.
  @Post('branches/:branchId/staff')
  create(
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body('name') name: string,
  ) {
    return this.svc.create(branchId, name);
  }

  // Generate or reset the shared branch password.
  @Post('branches/:branchId/staff/reset')
  resetPassword(
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ) {
    return this.svc.resetBranchPassword(branchId);
  }

  // Activate or deactivate one employee using their Staff ID.
  @Patch('staff/:staffId/status')
  setActive(
    @Param('staffId') staffId: string,
    @Body() dto: StaffActiveDto,
  ) {
    return this.svc.setActive(staffId, dto.isActive);
  }
}