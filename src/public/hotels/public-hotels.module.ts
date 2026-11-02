import { Module } from '@nestjs/common';
import { PublicHotelsController } from './public-hotels.controller.js';
import { PublicHotelsService } from './public-hotels.service.js';

/** Public read-only hotel list. `PrismaService` is global. */
@Module({
  controllers: [PublicHotelsController],
  providers: [PublicHotelsService],
})
export class PublicHotelsModule {}
