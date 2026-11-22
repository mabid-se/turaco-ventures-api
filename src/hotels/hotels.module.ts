import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminHotelContentController } from './admin-hotel-content.controller.js';
import { AdminHotelRatesController } from './admin-hotel-rates.controller.js';
import { AdminHotelRoomTypesController } from './admin-hotel-room-types.controller.js';
import { AdminHotelsController } from './admin-hotels.controller.js';
import { HotelContentService } from './hotel-content.service.js';
import { HotelRatesService } from './hotel-rates.service.js';
import { HotelsService } from './hotels.service.js';

/** Staff hotel management: hotels, images, room types and nightly rates (M3-03). */
@Module({
  imports: [AuthModule],
  controllers: [
    AdminHotelsController,
    AdminHotelContentController,
    AdminHotelRoomTypesController,
    AdminHotelRatesController,
  ],
  providers: [HotelsService, HotelContentService, HotelRatesService],
})
export class HotelsModule {}
