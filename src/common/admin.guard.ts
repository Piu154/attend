
import {
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';

import { AdminAuthService } from '../services/admin-auth.service';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly auth: AdminAuthService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const request = ctx.switchToHttp().getRequest();

    const token = request.cookies?.[this.auth.getCookieName()];

    const result = await this.auth.me(token);

    request.admin = result.admin;

    return true;
  }
}
