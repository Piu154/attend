import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { JwtModule } from '@nestjs/jwt';
import { Restaurant } from './entities/restaurant.entity';
import { Branch } from './entities/branch.entity';
import { RestaurantTable } from './entities/restaurant-table.entity';
import { QrCode } from './entities/qr-code.entity';
import { MenuCategory } from './entities/menu-category.entity';
import { MenuItem } from './entities/menu-item.entity';
import { AssistRequest } from './entities/assist-request.entity';
import { AssistRequests1700000000002 } from './migrations/1700000000002-assist-requests';
import { Phase2Design1700000000003 } from './migrations/1700000000003-phase2-design';
import { PlatformUpgrade1700000000005 } from './migrations/1700000000005-platform-upgrade';
import { Vendor } from './entities/vendor.entity';
import { ChangeRequest } from './entities/change-request.entity';
import { AdminVenuesService } from './services/admin-venues.service';
import { AdminVenuesController } from './controllers/admin-venues.controller';

import { RequestBell1700000000004 } from './migrations/1700000000004-request-bell';
import { RestaurantSettings } from './entities/restaurant-settings.entity';
import { User } from './entities/user.entity';
import { CustomerSession } from './entities/customer-session.entity';
import { RequestNotification } from './entities/request-notification.entity';
import { RequestStatusHistory } from './entities/request-status-history.entity';
import { HealthController } from './controllers/health.controller';
import { AuthService } from './services/auth.service';
import { AuthController } from './controllers/auth.controller';
import { AssistService } from './services/assist.service';
import { AssistPublicController } from './controllers/assist-public.controller';
import { RequestsController } from './controllers/requests.controller';
import { InitSchema1700000000000 } from './migrations/1700000000000-init-schema';
import { MenuSchema1700000000001 } from './migrations/1700000000001-menu-schema';
import { MenuService } from './services/menu.service';
import { MenuController } from './controllers/menu.controller';
import { CustomerPageController } from './controllers/customer-page.controller';
import { RestaurantsService } from './services/restaurants.service';
import { BranchesService } from './services/branches.service';
import { TablesService } from './services/tables.service';
import { AdminGuard } from './common/admin.guard';
import { RestaurantGuard } from './common/restaurant.guard';
import { RestaurantsController } from './controllers/restaurants.controller';
import { AdminController } from './controllers/admin.controller';
import { BranchesController } from './controllers/branches.controller';
import { TablesController } from './controllers/tables.controller';
import { PublicController } from './controllers/public.controller';
import { RootController } from './controllers/root.controller';
import { BranchStaff1700000000006 } from './migrations/1700000000006-branch-staff';
import { RequestTracking1700000000007 } from './migrations/1700000000007-request-tracking';
import { FiveServices1700000000008 } from './migrations/1700000000008-five-services';
import { StaffLabelsReview1700000000009 } from './migrations/1700000000009-staff-labels-review';
import { TrackController } from './controllers/track.controller';
import { AdminStaffService } from './services/admin-staff.service';
import { AdminStaffController } from './controllers/admin-staff.controller';
import { AdminUser } from './entities/admin-user.entity';
import { AdminSession } from './entities/admin-session.entity';
import { AdminPasswordReset } from './entities/admin-password-reset.entity';
import { AdminActivityLog } from './entities/admin-activity-log.entity';
import { AdminAuthController } from './controllers/admin-auth.controller';
import { AdminAuthService } from './services/admin-auth.service';
import { AdminAuth1700000000010 } from './migrations/1700000000010-admin-auth';
import { AdminUsersController } from './controllers/admin-users.controller';
import { AdminUsersService } from './services/admin-users.service';
import { AdminSessionGuard } from './common/admin-session.guard';
import { AdminSessionService } from './services/admin-session.service';
import { RegistrationModule } from './registration/registration.module';
import { MailModule } from './mail/mail.module';
import { AccountInvitations1700000000012 } from './migrations/1700000000012-account-invitations';
import { AccountInvitation } from './entities/account-invitation.entity';
import { InvitationsService } from './services/invitations.service';
import { AdminInvitationsController, SetupController } from './controllers/invitations.controller';
import { AddOwnerName1700000000011 } from './migrations/1700000000011-add-owner-name';
import { BranchSharedStaffPassword1700000000013 } from './migrations/1700000000013-branch-shared-staff-password';
const entities = [Restaurant, Branch, RestaurantTable, QrCode, MenuCategory, MenuItem, AssistRequest,
  RestaurantSettings, User, CustomerSession, RequestNotification, RequestStatusHistory,AdminUser,
  AdminSession,
  AdminPasswordReset,
  AdminActivityLog,
  AccountInvitation
];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 30 }]),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => {
        const secret = cfg.get<string>('JWT_SECRET');
        if (!secret || secret.length < 32) throw new Error('JWT_SECRET is missing or shorter than 32 characters (see .env)');
        return { secret, signOptions: { expiresIn: '12h' } };
      },
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres' as const,
        url: cfg.get<string>('DATABASE_URL') ?? 'postgres://attend:attend@localhost:5432/attend',
        entities,
       migrations: [AddOwnerName1700000000011,InitSchema1700000000000, MenuSchema1700000000001, AssistRequests1700000000002, Phase2Design1700000000003, RequestBell1700000000004,PlatformUpgrade1700000000005,BranchStaff1700000000006,RequestTracking1700000000007,FiveServices1700000000008, StaffLabelsReview1700000000009,AdminAuth1700000000010,AccountInvitations1700000000012,BranchSharedStaffPassword1700000000013],
        migrationsRun: true,
        synchronize: false,
      }),
    }),
    TypeOrmModule.forFeature(entities),
    RegistrationModule,
    MailModule
  ],
  controllers: [AdminUsersController,AdminAuthController,RestaurantsController, AdminController, RootController,BranchesController, TablesController, PublicController, MenuController, CustomerPageController, AssistPublicController, RequestsController, HealthController, AuthController,AdminVenuesController,AdminStaffController,TrackController,AdminInvitationsController, SetupController],
  providers: [AdminUsersService,AdminSessionService,InvitationsService,
AdminSessionGuard,AdminAuthService,AdminVenuesService,AuthService, AssistService, MenuService, RestaurantsService, BranchesService, TablesService, AdminGuard, RestaurantGuard,AdminStaffService],
})
export class AppModule {}