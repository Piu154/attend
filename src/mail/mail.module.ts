import { Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { InvitationMailService } from './invitation-mail.service';

@Module({
  providers: [MailService, InvitationMailService],
  exports: [MailService, InvitationMailService],
})
export class MailModule {}