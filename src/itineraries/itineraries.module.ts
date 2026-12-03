import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MeItinerariesController } from './me-itineraries.controller.js';
import { MeItinerariesService } from './me-itineraries.service.js';

/** Customer itineraries (M5-02). */
@Module({
  imports: [AuthModule],
  controllers: [MeItinerariesController],
  providers: [MeItinerariesService],
})
export class ItinerariesModule {}
