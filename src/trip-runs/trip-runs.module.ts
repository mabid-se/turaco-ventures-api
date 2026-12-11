import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TripRunStaffService } from './trip-run-staff.service.js';
import { TripRunsController } from './trip-runs.controller.js';
import { TripRunsService } from './trip-runs.service.js';

/** Trip runs (M6-01) and their staff (M6-01b): the trips that actually happen. */
@Module({
  imports: [AuthModule],
  controllers: [TripRunsController],
  providers: [TripRunsService, TripRunStaffService],
})
export class TripRunsModule {}
