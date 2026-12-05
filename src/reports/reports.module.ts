import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
import { TripRunsReportService } from './trip-runs-report.service.js';

/** Trip run summary (M6-05) and the date-range report with its CSV (M6-06). */
@Module({
  imports: [AuthModule],
  controllers: [ReportsController],
  providers: [ReportsService, TripRunsReportService],
})
export class ReportsModule {}
