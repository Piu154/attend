import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AdminGuard } from '../common/admin.guard';
import { InvitationsService } from '../services/invitations.service';
import { SetPasswordDto } from '../dto/setup.dto';

/** Admin: approve an application and email the setup link, or send that email again. */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminInvitationsController {
  constructor(private svc: InvitationsService) {}

  @Post('venues/:id/approve-and-invite') approve(@Param('id', ParseUUIDPipe) id: string) { return this.svc.approveAndInvite(id); }
  @Post('venues/:id/invite') invite(@Param('id', ParseUUIDPipe) id: string) { return this.svc.resend(id); }
}

/** The owner opens the emailed link and chooses a password. No login needed. */
@Controller('public/setup/:token')
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 20, ttl: 60_000 } })
export class SetupController {
  constructor(private svc: InvitationsService) {}

  @Get() preview(@Param('token') token: string) { return this.svc.preview(token); }
  @Post() complete(@Param('token') token: string, @Body() dto: SetPasswordDto) { return this.svc.complete(token, dto.password); }
}