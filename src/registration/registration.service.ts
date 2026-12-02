
import {
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes, createHash } from 'crypto';

import { Restaurant } from '../entities/restaurant.entity';
import { RegisterVenueDto } from '../dto/register-venue.dto';
import { MailService } from '../mail/mail.service';

@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  constructor(
    @InjectRepository(Restaurant)
    private readonly restaurantRepo: Repository<Restaurant>,

    private readonly mailService: MailService,
  ) {}

  async register(dto: RegisterVenueDto) {
    const email = dto.email.trim().toLowerCase();

    const existing = await this.restaurantRepo.findOne({
      where: { email },
    });

    if (existing) {
      throw new ConflictException(
        'A venue with this email already exists',
      );
    }

    const ownerKey = randomBytes(32).toString('hex');

    const ownerKeyHash = createHash('sha256')
      .update(ownerKey)
      .digest('hex');

    const restaurant = this.restaurantRepo.create({
      name: dto.venueName.trim(),
      ownerName: dto.name.trim(),
      email,
      phone: dto.contactNumber.trim(),
      address: dto.address.trim(),
      tenantType: dto.tenantType,
      status: 'pending',
      paymentStatus: 'due',
      ownerKeyHash,
      timezone: 'Asia/Kolkata',
    });

    await this.restaurantRepo.save(restaurant);

    // Send owner acknowledgement. Email failure must not undo registration.
    try {
    await this.mailService.sendNewRestaurantApplicationNotification(
  restaurant.name,
  restaurant.email,
  restaurant.ownerName ?? undefined,
);
    } catch (error) {
      this.logger.error(
        `Owner acknowledgement failed for ${restaurant.id}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    // Notify platform admin.
    try {
   await this.mailService.sendNewRestaurantApplicationNotification(
  restaurant.name,
  restaurant.email,
  restaurant.ownerName ?? undefined,
);
    } catch (error) {
      this.logger.error(
        `Admin notification failed for ${restaurant.id}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    return {
      success: true,
      message: 'Registration submitted successfully',
      registrationId: restaurant.id,
      status: restaurant.status,
    };
  }
}
