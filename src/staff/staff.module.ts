import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AppConfigModule } from '../config/config.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminStaffInvitesController } from './admin-staff-invites.controller.js';
import { AdminStaffController } from './admin-staff.controller.js';
import { PublicStaffInvitesController } from './public-staff-invites.controller.js';
import { StaffInvitesService } from './staff-invites.service.js';
import { StaffService } from './staff.service.js';

/**
 * `AdminStaffInvitesController` is listed first so `/admin/staff/invites` is
 * matched before any `:id` route on `/admin/staff`.
 */
@Module({
  imports: [AuditModule, AuthModule, AppConfigModule, PrismaModule],
  controllers: [AdminStaffInvitesController, AdminStaffController, PublicStaffInvitesController],
  providers: [StaffService, StaffInvitesService],
})
export class StaffModule {}
