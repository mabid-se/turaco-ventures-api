import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminTripsController } from './admin-trips.controller.js';
import { TripImagesService } from './trip-images.service.js';
import { TripsService } from './trips.service.js';

/** Staff trip management: trips, destination links and images (M3-05). */
@Module({
  imports: [AuthModule],
  controllers: [AdminTripsController],
  providers: [TripsService, TripImagesService],
})
export class TripsModule {}
