
import { Controller, Get } from '@nestjs/common';

@Controller()
export class RootController {

  @Get()
  home() {
    return {
      status: 'ok',
      message: 'ATTEND Backend is running successfully!',
    };
  }

  @Get('api')
  apiHome() {
    return {
      status: 'ok',
      message: 'ATTEND API is running successfully!',
      health: '/api/health',
    };
  }
}
