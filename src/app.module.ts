import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BookingRequestsModule } from './booking-requests/booking-requests.module.js';
import { AppConfigModule } from './config/config.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { DestinationsModule } from './destinations/destinations.module.js';
import { ExpensesModule } from './expenses/expenses.module.js';
import { GoogleContactsModule } from './google-contacts/google-contacts.module.js';
import { HealthModule } from './health/health.module.js';
import { HotelsModule } from './hotels/hotels.module.js';
import { IpBlocksModule } from './ip-blocks/ip-blocks.module.js';
import { ItinerariesModule } from './itineraries/itineraries.module.js';
import { LeadsModule } from './leads/leads.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { PublicDestinationsModule } from './public/destinations/public-destinations.module.js';
import { PublicHotelsModule } from './public/hotels/public-hotels.module.js';
import { PublicLeadsModule } from './public/leads/public-leads.module.js';
import { PublicQuotesModule } from './public/quotes/public-quotes.module.js';
import { PublicReviewsModule } from './public/reviews/public-reviews.module.js';
import { PublicTripsModule } from './public/trips/public-trips.module.js';
import { MediaModule } from './media/media.module.js';
import { PublicVehiclesModule } from './public/vehicles/public-vehicles.module.js';
import { QuotationsModule } from './quotations/quotations.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { StaffModule } from './staff/staff.module.js';
import { TripCostsModule } from './trip-costs/trip-costs.module.js';
import { TripRunsModule } from './trip-runs/trip-runs.module.js';
import { TripsModule } from './trips/trips.module.js';
import { UploadsModule } from './uploads/uploads.module.js';
import { VehiclesModule } from './vehicles/vehicles.module.js';
import { VendorsModule } from './vendors/vendors.module.js';
import { VisitsModule } from './visits/visits.module.js';

/**
 * Global default: 60 requests per minute per IP and per route. Public forms get
 * stricter per-route limits with `@Throttle` in M1.
 */
export const DEFAULT_THROTTLE = { name: 'default', ttl: 60_000, limit: 60 } as const;

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    AuthModule,
    HealthModule,
    PublicDestinationsModule,
    PublicTripsModule,
    PublicHotelsModule,
    PublicVehiclesModule,
    PublicLeadsModule,
    PublicQuotesModule,
    PublicReviewsModule,
    StaffModule,
    LeadsModule,
    GoogleContactsModule,
    QuotationsModule,
    ProfileModule,
    DashboardModule,
    BookingRequestsModule,
    ReviewsModule,
    ItinerariesModule,
    VendorsModule,
    DestinationsModule,
    HotelsModule,
    TripsModule,
    TripCostsModule,
    VehiclesModule,
    UploadsModule,
    MediaModule,
    TripRunsModule,
    ExpensesModule,
    PaymentsModule,
    ReportsModule,
    AuditModule,
    VisitsModule,
    IpBlocksModule,
    ThrottlerModule.forRoot([DEFAULT_THROTTLE]),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
