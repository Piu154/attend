
import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
  Post,
} from '@nestjs/common';

import { AdminGuard } from '../common/admin.guard';
import { RestaurantsService } from '../services/restaurants.service';
import { StatusQueryDto } from '../dto/dtos';
import { MailService } from '../mail/mail.service';
import { InvitationsService } from '../services/invitations.service';
@Controller('admin/restaurants')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly svc: RestaurantsService,
    private readonly mailService: MailService,
    private readonly invitations: InvitationsService,
  ) {}

  @Get()
  list(@Query() q: StatusQueryDto) {
    return this.svc.list(q.status);
  }

  @Patch(':id/approve')
async approve(@Param('id', ParseUUIDPipe) id: string) {
  const result = await this.invitations.approveAndInvite(id);

  console.log('APPROVAL EMAIL RESULT:', result);

  return result;
}
  @Patch(':id/reject')
  reject(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.setStatus(id, 'rejected');
  }

  @Patch(':id/suspend')
  suspend(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.setStatus(id, 'suspended');
  }

  @Post('test-email')
  async testEmail() {
    await this.mailService.sendTestEmail();

    return {
      success: true,
      message: 'Test email sent successfully',
    };
  }
}
