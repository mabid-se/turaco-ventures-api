import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminDestinationContentController } from './admin-destination-content.controller.js';
import { AdminDestinationsController } from './admin-destinations.controller.js';
import { DestinationContentService } from './destination-content.service.js';
import { DestinationsService } from './destinations.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AdminDestinationsController, AdminDestinationContentController],
  providers: [DestinationsService, DestinationContentService],
})
export class DestinationsModule {}
