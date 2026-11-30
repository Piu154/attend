import {
  ConflictException, HttpException, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AssistRequest, RequestStatus, RequestType } from '../entities/assist-request.entity';
import { isUniqueViolation, randomToken, sha256 } from '../common/crypto';
import { TablesService } from './tables.service';

const OPEN: RequestStatus[] = ['pending', 'approved', 'accepted', 'in_progress'];
const CLOSED: RequestStatus[] = ['completed', 'rejected', 'expired'];
const iso = (d: Date | null) => (d ? d.toISOString() : null);

@Injectable()
export class AssistService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(AssistRequest) private repo: Repository<AssistRequest>,
    private tables: TablesService,
    private cfg: ConfigService,
  ) {}

  private num(key: string, fallback: number) {
    const n = Number(this.cfg.get(key));
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }
  // how long a customer waits before they can send the request again (default 5 minutes)
  private get cooldownMs() { return this.num('REMIND_COOLDOWN_SECONDS', 300) * 1000; }
  // gap between two "someone is on it" messages from staff (default 2 minutes, at most twice per round)
  private get bellGapMs() { return this.num('BELL_GAP_SECONDS', 120) * 1000; }
  // after this long without an answer, staff see the request as OVERDUE (default 5 minutes)
  private get overdueSeconds() { return this.num('REQUEST_OVERDUE_SECONDS', 300); }

  // ---- auto-close sweep: nothing stays open forever ----
  onModuleInit() {
    this.timer = setInterval(() => this.sweep().catch((e) => console.error('sweep failed', e)), 60_000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  /** Tickets nobody finished (waiting OR in progress) are closed after 30 minutes without activity. */
  async sweep() {
    await this.repo.query(
      `UPDATE "assist_requests" SET "status"='expired', "closedBy"='timeout', "closedAt"=now()
       WHERE "status" IN ('pending','approved')
         AND GREATEST("createdAt", "remindedAt", "approvedAt") < now() - ($1 * interval '1 minute')`,
      [this.num('REQUEST_AUTO_CLOSE_MINUTES', 30)],
    );
  }

  // ---- views ----
  /** When the customer may send the request again (null once it is finished). */
  private sendAgainAt(r: AssistRequest): string | null {
    if (r.status !== 'pending' && r.status !== 'approved') return null;
    const since = r.status === 'approved' && r.approvedAt ? r.approvedAt : (r.remindedAt ?? r.createdAt);
    return new Date(since.getTime() + this.cooldownMs).toISOString();
  }

  private customerView(r: AssistRequest) {
    return {
      id: r.id, type: r.type, details: r.details, status: r.status, reminders: r.reminders,
      rejectReason: r.rejectReason, bellAt: iso(r.lastBellAt ?? r.bellAt), bellCount: r.bellCount, createdAt: iso(r.createdAt),
      approvedAt: iso(r.approvedAt), closedAt: iso(r.closedAt),
      // "Send it again" opens this long after the request was sent, accepted, or last sent again
      remindAvailableAt: this.sendAgainAt(r),
    };
  }
  private staffView(r: AssistRequest) {
    return {
      id: r.id,
      branch: { id: r.branchId, name: r.branch?.branchName },
      table: { id: r.tableId, number: r.table?.tableNumber },
      type: r.type, details: r.details, status: r.status, reminders: r.reminders,
      remindedAt: iso(r.remindedAt), bellAt: iso(r.lastBellAt ?? r.bellAt), bellCount: r.bellCount, createdAt: iso(r.createdAt),
      // when staff may next tell the customer "someone is on it" (null when not allowed any more)
      bellAvailableAt: r.status === 'pending' && r.bellCount < 2
        ? new Date(Math.max(r.createdAt.getTime(), r.remindedAt?.getTime() ?? 0, r.lastBellAt?.getTime() ?? 0) + this.bellGapMs).toISOString() : null,
      overdue: r.status === 'pending' && Date.now() - r.createdAt.getTime() > this.overdueSeconds * 1000,
      approvedAt: iso(r.approvedAt), closedAt: iso(r.closedAt), closedBy: r.closedBy, rejectReason: r.rejectReason,
      // the branch login is shared, so this is a label picked on the phone ("Staff 2"), not an account
      acceptedBy: r.acceptedByLabel ?? (r.acceptedBy ? `${r.branch?.branchName ?? 'Branch'} Staff` : null),
      servedBy: r.servedByLabel,
    };
  }

  // ---- customer side (identified only by the QR token) ----
  private async openForTable(tableId: string) {
    return this.repo.findOne({ where: { tableId, status: In(OPEN) } });
  }

  /** Creates the request. The secret tracking token is returned ONCE, only its hash is stored. */
  async create(token: string, dto: { type: string; details?: string }) {
    const info = await this.tables.resolveToken(token);
    const existing = await this.openForTable(info.table.id);
    if (existing) return { existing: true, request: this.customerView(existing) };
    const trackingToken = randomToken();
    try {
      const saved = await this.repo.save(this.repo.create({
        restaurantId: info.restaurant.id, branchId: info.branch.id, tableId: info.table.id,
        type: dto.type as RequestType, details: dto.details?.trim() || null, status: 'pending',
        trackingHash: sha256(trackingToken),
      }));
      return { existing: false, request: this.customerView(saved), trackingToken };
    } catch (e) {
      if (isUniqueViolation(e)) { // two scans at the same moment
        const again = await this.openForTable(info.table.id);
        if (again) return { existing: true, request: this.customerView(again) };
      }
      throw e;
    }
  }

  /** Open request, or one closed in the last 10 minutes (so the customer still sees the result). */
  async current(token: string) {
    const info = await this.tables.resolveToken(token);
    const r = await this.repo.findOne({ where: { tableId: info.table.id }, order: { createdAt: 'DESC' } });
    const fresh = r && (OPEN.includes(r.status) || (r.closedAt && Date.now() - r.closedAt.getTime() < 10 * 60_000));
    return { serverTime: new Date().toISOString(), request: fresh ? this.customerView(r) : null };
  }

  /**
   * The customer sends the request again, after the wait time, if it is still not resolved
   * (whether staff have not answered yet, or accepted it and nobody came). It goes back to the top
   * of the staff screen as "raised again" and a fresh round starts.
   */
  private async raise(r: AssistRequest) {
    if (r.status !== 'pending' && r.status !== 'approved') throw new ConflictException(`Request is already ${r.status}`);
    const since = r.status === 'approved' && r.approvedAt ? r.approvedAt : (r.remindedAt ?? r.createdAt);
    const wait = since.getTime() + this.cooldownMs - Date.now();
    if (wait > 0) {
      throw new HttpException({ statusCode: 429, message: 'Please wait a little before sending it again', retryAfterSeconds: Math.ceil(wait / 1000) }, 429);
    }
    const res = await this.repo.update({ id: r.id, status: r.status }, {
      status: 'pending', approvedAt: null, acceptedBy: null, bellAt: null, bellCount: 0, lastBellAt: null,
      remindedAt: new Date(), reminders: () => '"reminders" + 1',
    });
    if (!res.affected) throw new ConflictException('This request just changed. Please check again.');
    return { request: this.customerView(await this.repo.findOneOrFail({ where: { id: r.id } })) };
  }

  // ---- customer tracking link (no QR, no login) ----
  private async byTracking(token: string) {
    const r = await this.repo.findOne({
      where: { trackingHash: sha256(token) },
      relations: { table: true, branch: { restaurant: true } },
    });
    if (!r || r.branch.restaurant.status !== 'approved') throw new NotFoundException('This tracking link is not valid');
    return r;
  }

  async track(token: string) {
    const r = await this.byTracking(token);
    return {
      serverTime: new Date().toISOString(),
      venue: r.branch.restaurant.name,
      branch: { name: r.branch.branchName, address: r.branch.address },
      table: { number: r.table.tableNumber },
      request: this.customerView(r),
      // after a BILL is served the customer is invited to leave a Google review
      reviewUrl: r.type === 'bill' && r.status === 'completed' ? r.branch.restaurant.googleReviewUrl : null,
    };
  }
  async trackRaise(token: string) { return this.raise(await this.byTracking(token)); }

  // ---- staff side ----
  async queue(restaurantId: string, branchId?: string) {
    const rows = await this.repo.find({
      where: { restaurantId, status: In(OPEN), ...(branchId ? { branchId } : {}) },
      relations: { table: true, branch: true },
    });
    const needsAction = rows.filter((r) => r.status === 'pending').sort((a, b) =>
      (Number(!!b.remindedAt) - Number(!!a.remindedAt)) ||
      (a.remindedAt && b.remindedAt ? b.remindedAt.getTime() - a.remindedAt.getTime() : a.createdAt.getTime() - b.createdAt.getTime()));
    const inProgress = rows.filter((r) => r.status === 'approved').sort((a, b) => a.approvedAt!.getTime() - b.approvedAt!.getTime());
    return {
      serverTime: new Date().toISOString(), overdueAfterSeconds: this.overdueSeconds,
      needsAction: needsAction.map((r) => this.staffView(r)), inProgress: inProgress.map((r) => this.staffView(r)),
    };
  }

  async history(restaurantId: string, branchId?: string) {
    const rows = await this.repo.find({
      where: { restaurantId, status: In(CLOSED), ...(branchId ? { branchId } : {}) },
      relations: { table: true, branch: true }, order: { closedAt: 'DESC' }, take: 50,
    });
    return rows.map((r) => this.staffView(r));
  }

  /**
   * One atomic update: it only succeeds if the request is still in the expected state AND belongs to this
   * venue (and branch, for a branch login). A request of another branch looks exactly like "not found".
   */
  private async transition(restaurantId: string, id: string, from: RequestStatus, patch: Record<string, unknown>, branchId?: string) {
    const scope = { id, restaurantId, ...(branchId ? { branchId } : {}) };
    const res = await this.repo.update({ ...scope, status: from }, patch as any);
    if (!res.affected) {
      const cur = await this.repo.findOne({ where: scope });
      if (!cur) throw new NotFoundException('Request not found');
      throw new ConflictException(`Request is already ${cur.status}`);
    }
    return this.staffView(await this.repo.findOneOrFail({ where: { id }, relations: { table: true, branch: true } }));
  }

  /**
   * "Someone is on it, please wait". Only while the request is still waiting, every 2 minutes,
   * at most twice per round. One atomic update, so two staff phones can never both send it.
   */
  async bell(restaurantId: string, id: string, branchId?: string) {
    const qb = this.repo
      .createQueryBuilder()
      .update(AssistRequest)
      .set({ bellCount: () => '"bellCount" + 1', lastBellAt: () => 'now()', bellAt: () => 'now()' })
      .where('"id" = :id AND "restaurantId" = :restaurantId', { id, restaurantId })
      .andWhere(`"status" = 'pending' AND "bellCount" < 2`)
      .andWhere(`now() - GREATEST("createdAt", "remindedAt", "lastBellAt") >= make_interval(secs => :gap)`, { gap: this.bellGapMs / 1000 });
    if (branchId) qb.andWhere('"branchId" = :branchId', { branchId });
    const res = await qb.execute();
    if (!res.affected) {
      const cur = await this.repo.findOne({ where: { id, restaurantId, ...(branchId ? { branchId } : {}) } });
      if (!cur) throw new NotFoundException('Request not found');
      if (cur.status !== 'pending') throw new ConflictException(`Request is already ${cur.status}`);
      if (cur.bellCount >= 2) throw new ConflictException('The customer has already been reassured twice. They can send the request again after a few minutes.');
      const last = Math.max(cur.createdAt.getTime(), cur.remindedAt?.getTime() ?? 0, cur.lastBellAt?.getTime() ?? 0);
      throw new HttpException({ statusCode: 429, message: 'Please wait a little before reassuring the customer again', retryAfterSeconds: Math.max(1, Math.ceil((last + this.bellGapMs - Date.now()) / 1000)) }, 429);
    }
    return this.staffView(await this.repo.findOneOrFail({ where: { id }, relations: { table: true, branch: true } }));
  }
  approve(restaurantId: string, id: string, branchId?: string, userId?: string, label?: string) {
    return this.transition(restaurantId, id, 'pending', { status: 'approved', approvedAt: new Date(), acceptedBy: userId ?? null, acceptedByLabel: label ?? null }, branchId);
  }
  /** Staff mark the request as served. This closes it, and the customer sees "Thank you! Need anything else?" */
  serve(restaurantId: string, id: string, branchId?: string, label?: string) {
    return this.transition(restaurantId, id, 'approved', { status: 'completed', closedBy: 'staff', closedAt: new Date(), servedByLabel: label ?? null }, branchId);
  }
  reject(restaurantId: string, id: string, reason?: string, branchId?: string) {
    return this.transition(restaurantId, id, 'pending', { status: 'rejected', rejectReason: reason?.trim() || null, closedBy: 'staff', closedAt: new Date() }, branchId);
  }
}