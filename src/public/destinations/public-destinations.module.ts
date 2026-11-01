import { Module } from '@nestjs/common';
import { PublicDestinationsController } from './public-destinations.controller.js';
import { PublicDestinationsService } from './public-destinations.service.js';

/** Public read-only destination pages. `PrismaService` is global. */
@Module({
  controllers: [PublicDestinationsController],
  providers: [PublicDestinationsService],
})
export class PublicDestinationsModule {}
