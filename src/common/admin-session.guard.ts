import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
} from '@nestjs/common';
import { Request } from 'express';
import { AdminAuthService } from '../services/admin-auth.service';
import { AdminRole } from '../entities/admin-user.entity';

@Injectable()
export class AdminSessionGuard implements CanActivate {
  constructor(private readonly auth: AdminAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    const token = request.cookies?.[this.auth.getCookieName()];

    const result = await this.auth.me(token);

    if (result.admin.role !== AdminRole.SUPER_ADMIN) {
      throw new ForbiddenException('Super Admin access required');
    }

    (request as any).admin = result.admin;

    return true;
  }
}