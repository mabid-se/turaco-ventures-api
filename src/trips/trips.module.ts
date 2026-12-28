import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminTripContentController } from './admin-trip-content.controller.js';
import { AdminTripsController } from './admin-trips.controller.js';
import { TripContentService } from './trip-content.service.js';
import { TripDeparturesService } from './trip-departures.service.js';
import { TripImagesService } from './trip-images.service.js';
import { TripQuotationPlanService } from './trip-quotation-plan.service.js';
import { TripsService } from './trips.service.js';

/** Staff trip management: trips, destination links and images (M3-05), itinerary, inclusions and departures (M3-06). */
@Module({
  imports: [AuthModule],
  controllers: [AdminTripsController, AdminTripContentController],
  providers: [
    TripsService,
    TripImagesService,
    TripContentService,
    TripDeparturesService,
    TripQuotationPlanService,
  ],
})
export class TripsModule {}
