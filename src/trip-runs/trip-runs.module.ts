import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TripRunsController } from './trip-runs.controller.js';
import { TripRunsService } from './trip-runs.service.js';

/** Trip runs (M6-01): the trips that actually happen; expenses and payments hang on them later. */
@Module({
  imports: [AuthModule],
  controllers: [TripRunsController],
  providers: [TripRunsService],
})
export class TripRunsModule {}
