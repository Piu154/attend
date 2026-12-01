import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AdminAuthService } from '../services/admin-auth.service';

@Controller('admin-auth')
export class AdminAuthController {
  constructor(private readonly auth: AdminAuthService) {}

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: { email: string; password: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (
      typeof body?.email !== 'string' ||
      typeof body?.password !== 'string' ||
      !body.email.trim() ||
      !body.password
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.auth.login(body.email, body.password, res, req);
  }

  @Get('me')
  async me(@Req() req: Request) {
    const token = req.cookies?.[this.auth.getCookieName()];
    return this.auth.me(token);
  }

  // Initial Super Admin registration
  @Post('bootstrap')
  @HttpCode(201)
  async bootstrap(
    @Body()
    body: {
      email: string;
      password: string;
      fullName: string;
    },
  ) {
    if (
      !body ||
      typeof body.email !== 'string' ||
      typeof body.password !== 'string' ||
      typeof body.fullName !== 'string' ||
      !body.email.trim() ||
      !body.password ||
      !body.fullName.trim()
    ) {
      throw new UnauthorizedException('Invalid registration details');
    }

    return this.auth.bootstrap(
      body.email,
      body.password,
      body.fullName,
    );
  }

  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = req.cookies?.[this.auth.getCookieName()];
    return this.auth.logout(token, res);
  }
}