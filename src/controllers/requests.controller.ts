import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { CurrentRestaurant, CurrentUser, RestaurantGuard } from '../common/restaurant.guard';
import { Restaurant } from '../entities/restaurant.entity';
import { User } from '../entities/user.entity';
import { AssistService } from '../services/assist.service';
import { QueueQueryDto, StaffActionDto } from '../dto/assist.dto';
import { cleanLabel } from '../common/labels';

/**
 * The live request board.
 * A branch staff login only ever sees and changes ITS OWN branch.
 * Staff accept a request (In Progress), reassure a waiting customer, and mark it Served.
 * "Staff 1 / Staff 2" is just a label sent by the phone that taps the button.
 */
@Controller('requests')
@UseGuards(RestaurantGuard)
export class RequestsController {
  constructor(private svc: AssistService) {}

  @Get()
  queue(@CurrentRestaurant() r: Restaurant, @CurrentUser() u: User | null, @Query() q: QueueQueryDto) {
    return this.svc.queue(r.id, u?.branchId ?? q.branchId);
  }

  @Get('history')
  history(@CurrentRestaurant() r: Restaurant, @CurrentUser() u: User | null, @Query() q: QueueQueryDto) {
    return this.svc.history(r.id, u?.branchId ?? q.branchId);
  }

  /** "Someone is on it, please wait": reassures a waiting customer (every 2 minutes, at most twice per round). */
  @Patch(':id/bell')
  bell(@CurrentRestaurant() r: Restaurant, @CurrentUser() u: User | null, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.bell(r.id, id, u?.branchId ?? undefined);
  }

  @Patch(':id/approve')
  approve(@CurrentRestaurant() r: Restaurant, @CurrentUser() u: User | null, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StaffActionDto) {
    return this.svc.approve(r.id, id, u?.branchId ?? undefined, u?.id, cleanLabel(dto.staff));
  }

  @Patch(':id/serve')
  serve(@CurrentRestaurant() r: Restaurant, @CurrentUser() u: User | null, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StaffActionDto) {
    return this.svc.serve(r.id, id, u?.branchId ?? undefined, cleanLabel(dto.staff));
  }
}