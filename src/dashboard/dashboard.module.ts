import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminDashboardController } from './admin-dashboard.controller.js';
import { DashboardInsightsService } from './dashboard-insights.service.js';
import { DashboardService } from './dashboard.service.js';

/** `GET /admin/dashboard` and its insights (M4-08). `AuthModule` exports the permissions guard. */
@Module({
  imports: [AuthModule],
  controllers: [AdminDashboardController],
  providers: [DashboardService, DashboardInsightsService],
})
export class DashboardModule {}
