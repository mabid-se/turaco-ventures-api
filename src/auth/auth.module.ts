import { Module } from '@nestjs/common';
import { AppConfigModule } from '../config/config.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthService } from './auth.service.js';
import { OptionalCustomerGuard } from './optional-customer.guard.js';
import { PermissionsGuard } from './permissions.guard.js';

/**
 * Owns the Better Auth instance. The HTTP handler is mounted by
 * `configureApp()` because these routes sit outside the `/api/v1` prefix.
 *
 * `PermissionsGuard` is exported so any module with guarded controllers
 * (`@RequirePermission`) can resolve it from its own injector.
 */
@Module({
  imports: [AppConfigModule, NotificationsModule, PrismaModule],
  providers: [AuthService, PermissionsGuard, OptionalCustomerGuard],
  exports: [AuthService, PermissionsGuard, OptionalCustomerGuard],
})
export class AuthModule {}
