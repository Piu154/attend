import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes, createHash } from 'crypto';

import { Restaurant } from '../entities/restaurant.entity';
import { RegisterVenueDto } from '../dto/register-venue.dto';
import { MailService } from '../mail/mail.service';
import { InvitationMailService } from '../mail/invitation-mail.service';

@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  constructor(
    @InjectRepository(Restaurant)
    private readonly restaurantRepo: Repository<Restaurant>,
    private readonly mailService: MailService,
    private readonly invitationMail: InvitationMailService,
  ) {}

  async register(dto: RegisterVenueDto) {
    const email = dto.email.trim().toLowerCase();

    const existing = await this.restaurantRepo.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException('A venue with this email already exists');
    }

    const ownerKey = randomBytes(32).toString('hex');
    const ownerKeyHash = createHash('sha256').update(ownerKey).digest('hex');

    const restaurant = this.restaurantRepo.create({
      name: dto.venueName.trim(),
      ownerName: dto.name.trim(),
      email,
      phone: dto.contactNumber.trim(),
      address: dto.address.trim(),
      tenantType: dto.tenantType,
      // a mall food court is on the Mall plan, everything else starts on Standard
      planTier: dto.tenantType === 'MALL_FOOD_COURT' ? 'MALL_15K' : 'STANDARD_3K',
      status: 'pending',
      paymentStatus: 'due',
      ownerKeyHash,
      timezone: 'Asia/Kolkata',
    });

    await this.restaurantRepo.save(restaurant);

    // 1. a "we received your application" email to the APPLICANT. A mail failure never undoes the registration.
    try {
      await this.invitationMail.sendApplicationReceived(restaurant.email, restaurant.name, restaurant.ownerName ?? undefined);
    } catch (error) {
      this.logger.error(`Applicant acknowledgement failed for ${restaurant.id}`, error instanceof Error ? error.stack : String(error));
    }

    // 2. a "new application" alert to the PLATFORM ADMIN
    try {
      await this.mailService.sendNewRestaurantApplicationNotification(restaurant.name, restaurant.email, restaurant.ownerName ?? undefined);
    } catch (error) {
      this.logger.error(`Admin notification failed for ${restaurant.id}`, error instanceof Error ? error.stack : String(error));
    }

    return {
      success: true,
      message: 'Registration submitted successfully',
      registrationId: restaurant.id,
      status: restaurant.status,
    };
  }
}