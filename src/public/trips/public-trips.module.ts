import { Module } from '@nestjs/common';
import { PublicTripsController } from './public-trips.controller.js';
import { PublicTripsService } from './public-trips.service.js';

/** Public read-only trip pages. `PrismaService` is global. */
@Module({
  controllers: [PublicTripsController],
  providers: [PublicTripsService],
})
export class PublicTripsModule {}
