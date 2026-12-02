
import {
  Body,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';

import { RegistrationService } from './registration.service';
import { RegisterVenueDto } from '../dto/register-venue.dto';

@Controller('registration')
export class RegistrationController {
  constructor(
    private readonly registrationService: RegistrationService,
  ) {}

  @Post()
  @HttpCode(201)
  register(@Body() dto: RegisterVenueDto) {
    return this.registrationService.register(dto);
  }
}
