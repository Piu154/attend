
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as argon2 from 'argon2';
import { randomBytes, createHash } from 'crypto';
import { AdminRole } from '../entities/admin-user.entity';
import { timingSafeEqual } from 'crypto';
import { AdminUser } from '../entities/admin-user.entity';
import { AdminSession } from '../entities/admin-session.entity';

const COOKIE_NAME =
  process.env.ADMIN_SESSION_COOKIE || 'attend_admin_session';

@Injectable()
export class AdminAuthService {
  constructor(
    @InjectRepository(AdminUser)
    private readonly users: Repository<AdminUser>,

    @InjectRepository(AdminSession)
    private readonly sessions: Repository<AdminSession>,
  ) {}

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private sessionTtl(): number {
    return Number(process.env.ADMIN_SESSION_TTL_HOURS || 12) * 60 * 60 * 1000;
  }

  private idleTtl(): number {
    return Number(process.env.ADMIN_SESSION_IDLE_MINUTES || 60) * 60 * 1000;
  }
async bootstrap(
  email: string,
  password: string,
  fullName: string,
) {
  // Allow registration only if no Super Admin exists.
  const existing = await this.users.count({
    where: { role: AdminRole.SUPER_ADMIN },
  });

  if (existing > 0) {
    throw new UnauthorizedException(
      'Initial admin registration is already completed',
    );
  }

  const normalizedEmail = email.trim().toLowerCase();

  const existingEmail = await this.users.findOne({
    where: { email: normalizedEmail },
  });

  if (existingEmail) {
    throw new UnauthorizedException('Email already registered');
  }

  if (password.length < 12) {
    throw new UnauthorizedException(
      'Password must contain at least 12 characters',
    );
  }

  const passwordHash = await argon2.hash(password);

  const admin = this.users.create({
    email: normalizedEmail,
    passwordHash,
    fullName: fullName.trim(),
    role: AdminRole.SUPER_ADMIN,
    isActive: true,
  });

  const saved = await this.users.save(admin);

  return {
    message: 'Initial admin account created successfully',
    admin: {
      id: saved.id,
      email: saved.email,
      fullName: saved.fullName,
      role: saved.role,
    },
  };
}
  private cookieOptions() {
    const sameSite = process.env.ADMIN_COOKIE_SAME_SITE || 'lax';

    return {
      httpOnly: true,
      secure: process.env.ADMIN_COOKIE_SECURE === 'true',
      sameSite: sameSite as 'lax' | 'strict' | 'none',
      path: '/',
    };
  }

  async login(
    email: string,
    password: string,
    res: any,
    req: any,
  ) {
    const normalizedEmail = email.trim().toLowerCase();

    const admin = await this.users
      .createQueryBuilder('admin')
      .addSelect('admin.passwordHash')
      .where('LOWER(admin.email) = :email', {
        email: normalizedEmail,
      })
      .getOne();

    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await argon2.verify(admin.passwordHash, password);

    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(rawToken);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.sessionTtl());

    const session = this.sessions.create({
      adminId: admin.id,
      tokenHash,
      expiresAt,
      lastSeenAt: now,
      ipAddress: req.ip || null,
      userAgent: req.headers['user-agent'] || null,
    });

    await this.sessions.save(session);

    await this.users.update(admin.id, {
      lastLoginAt: now,
    });

    res.cookie(COOKIE_NAME, rawToken, {
      ...this.cookieOptions(),
      maxAge: this.sessionTtl(),
      expires: expiresAt,
    });

    return {
      message: 'Login successful',
      admin: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
      },
    };
  }

  async me(rawToken?: string) {
    if (!rawToken) {
      throw new UnauthorizedException('Not authenticated');
    }

    const session = await this.sessions
      .createQueryBuilder('session')
      .innerJoinAndSelect('session.admin', 'admin')
      .where('session.tokenHash = :tokenHash', {
        tokenHash: this.hashToken(rawToken),
      })
      .andWhere('session.revokedAt IS NULL')
      .andWhere('session.expiresAt > :now', { now: new Date() })
      .andWhere('admin.isActive = true')
      .getOne();

    if (!session) {
      throw new UnauthorizedException('Session expired');
    }

    const now = new Date();

    if (
      now.getTime() - session.lastSeenAt.getTime() >
      this.idleTtl()
    ) {
      await this.sessions.update(session.id, {
        revokedAt: now,
      });

      throw new UnauthorizedException('Session expired');
    }

    // Update activity without extending absolute session expiration.
    await this.sessions.update(session.id, {
      lastSeenAt: now,
    });

    return {
      authenticated: true,
      admin: {
        id: session.admin.id,
        email: session.admin.email,
        fullName: session.admin.fullName,
        role: session.admin.role,
      },
    };
  }

  async logout(rawToken: string | undefined, res: any) {
    if (rawToken) {
      await this.sessions
  .createQueryBuilder()
  .update(AdminSession)
  .set({ revokedAt: new Date() })
  .where('token_hash = :tokenHash', {
    tokenHash: this.hashToken(rawToken),
  })
  .andWhere('revoked_at IS NULL')
  .execute();
    }

    res.clearCookie(COOKIE_NAME, this.cookieOptions());

    return {
      message: 'Logged out successfully',
    };
  }

  getCookieName() {
    return COOKIE_NAME;
  }
}
