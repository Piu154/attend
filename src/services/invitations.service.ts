import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AccountInvitation } from '../entities/account-invitation.entity';
import { PlanTier, Restaurant } from '../entities/restaurant.entity';
import { User } from '../entities/user.entity';
import { isUniqueViolation, randomToken, sha256 } from '../common/crypto';
import { hashPassword } from '../common/password';
import { PLANS } from '../common/plans';
import { slugify } from '../common/venue-utils';
import { InvitationMailService } from '../mail/invitation-mail.service';

const BAD_LINK = 'This setup link is not valid or has expired. Please ask for a new one.';

@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    @InjectRepository(AccountInvitation) private invites: Repository<AccountInvitation>,
    @InjectRepository(Restaurant) private venues: Repository<Restaurant>,
    @InjectRepository(User) private users: Repository<User>,
    private ds: DataSource,
    private cfg: ConfigService,
    private mail: InvitationMailService,
  ) {}

  /** Where the venue app lives. The setup link points there. */
  private get appUrl() {
    return (this.cfg.get<string>('VENUE_APP_URL') ?? 'http://localhost:5173').replace(/\/$/, '');
  }
  private get hours() {
    const n = Number(this.cfg.get('INVITE_HOURS'));
    return n > 0 ? n : 48;
  }

  private hasOwner(restaurantId: string) {
    return this.users.count({ where: { restaurantId, role: 'owner' } });
  }

  /** Approve a venue and email its owner the link to set a password. */
  async approveAndInvite(venueId: string) {
    const v = await this.venues.findOne({ where: { id: venueId } });
    if (!v) throw new NotFoundException('Venue not found');
    if (!v.slug) {
      const base = slugify(v.name);
      let slug = base;
      for (let n = 2; await this.venues.count({ where: { slug } }); n++) slug = `${base}-${n}`;
      v.slug = slug;
    }
    // a mall food court must be on the Mall plan, a restaurant on Standard or Pro
    if (PLANS[v.planTier]?.tenantType !== v.tenantType) {
      v.planTier = (v.tenantType === 'MALL_FOOD_COURT' ? 'MALL_15K' : 'STANDARD_3K') as PlanTier;
    }
    v.status = 'approved';
    await this.venues.save(v);
    const summary = { id: v.id, name: v.name, email: v.email, status: v.status };
    if (await this.hasOwner(v.id)) return { ...summary, invited: false, message: 'Approved. This venue already has an account.' };
    return { ...summary, invited: true, ...(await this.sendInvitation(v)) };
  }

  /** Send the setup email again (the older link stops working). */
  async resend(venueId: string) {
    const v = await this.venues.findOne({ where: { id: venueId } });
    if (!v) throw new NotFoundException('Venue not found');
    if (v.status !== 'approved') throw new ConflictException('Approve this venue first.');
    if (await this.hasOwner(v.id)) throw new ConflictException('The owner has already set a password.');
    return { invited: true, ...(await this.sendInvitation(v)) };
  }

  private async sendInvitation(v: Restaurant) {
    const token = randomToken();
    const expiresAt = new Date(Date.now() + this.hours * 3600_000);
    await this.ds.transaction(async (m) => {
      // only the newest link works
      await m.query(`UPDATE "account_invitations" SET "expiresAt" = now() WHERE "restaurantId" = $1 AND "usedAt" IS NULL AND "expiresAt" > now()`, [v.id]);
      await m.save(AccountInvitation, m.create(AccountInvitation, { restaurantId: v.id, email: v.email, tokenHash: sha256(token), expiresAt }));
    });
    const setupLink = `${this.appUrl}/setup-account/${token}`;
    try {
      await this.mail.sendInvitation(v.email, v.name, v.ownerName, setupLink, this.hours);
      return { emailSent: true, expiresAt };
    } catch (e) {
      this.logger.error(`Invitation email failed for ${v.id}: ${e instanceof Error ? e.message : e}`);
      // the venue stays approved; the admin gets the link to pass on by hand
      return { emailSent: false, emailError: e instanceof Error ? e.message : 'Email failed', setupLink, expiresAt };
    }
  }

  // ---- the owner's side (public, identified only by the secret link) ----
  private async find(token: string) {
    const inv = await this.invites.findOne({ where: { tokenHash: sha256(token) } });
    if (!inv || inv.usedAt || inv.expiresAt.getTime() < Date.now()) throw new NotFoundException(BAD_LINK);
    const v = await this.venues.findOne({ where: { id: inv.restaurantId } });
    if (!v || v.status !== 'approved') throw new NotFoundException(BAD_LINK);
    return { inv, v };
  }

  async preview(token: string) {
    const { v } = await this.find(token);
    return { venue: v.name, email: v.email, ownerName: v.ownerName };
  }

  /** Creates the owner account. The link works only once. */
  async complete(token: string, password: string) {
    const { inv, v } = await this.find(token);
    if (password.trim().toLowerCase() === v.email.toLowerCase()) throw new BadRequestException('Choose a password that is different from your email.');
    try {
      await this.ds.transaction(async (m) => {
        const used = await m
          .createQueryBuilder()
          .update(AccountInvitation)
          .set({ usedAt: () => 'now()' })
          .where('"id" = :id AND "usedAt" IS NULL', { id: inv.id })
          .execute();
        if (!used.affected) throw new NotFoundException(BAD_LINK); // two people used the link at the same moment
        await m.save(User, m.create(User, {
          restaurantId: v.id, branchId: null, name: v.ownerName || v.name, email: v.email.toLowerCase(),
          username: null, passwordHash: await hashPassword(password), role: 'owner',
        }));
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('An account with this email already exists. Please sign in.');
      throw e;
    }
    return { ok: true, email: v.email };
  }
}