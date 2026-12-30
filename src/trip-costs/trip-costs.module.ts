import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CompanyPricesService } from './company-prices.service.js';
import { TripCostsByTripController } from './trip-costs-by-trip.controller.js';
import { TripCostsController } from './trip-costs.controller.js';
import { TripCostsService } from './trip-costs.service.js';

/** The owner's trip cost calculator (M9-01), super admin only. */
@Module({
  imports: [AuthModule],
  controllers: [TripCostsByTripController, TripCostsController],
  providers: [TripCostsService, CompanyPricesService],
})
export class TripCostsModule {}
