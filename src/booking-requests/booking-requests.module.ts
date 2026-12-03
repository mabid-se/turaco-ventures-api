import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminBookingRequestsController } from './admin-booking-requests.controller.js';
import { AdminBookingRequestsService } from './admin-booking-requests.service.js';
import { MeBookingRequestsController } from './me-booking-requests.controller.js';
import { MeBookingRequestsService } from './me-booking-requests.service.js';

/** Booking requests: customers ask (M5-04), staff confirm or cancel (M5-05). */
@Module({
  imports: [AuthModule],
  controllers: [MeBookingRequestsController, AdminBookingRequestsController],
  providers: [MeBookingRequestsService, AdminBookingRequestsService],
})
export class BookingRequestsModule {}
