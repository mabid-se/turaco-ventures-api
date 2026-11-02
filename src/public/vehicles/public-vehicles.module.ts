import { Module } from '@nestjs/common';
import { PublicVehiclesController } from './public-vehicles.controller.js';
import { PublicVehiclesService } from './public-vehicles.service.js';

/** Public read-only vehicle list. `PrismaService` is global. */
@Module({
  controllers: [PublicVehiclesController],
  providers: [PublicVehiclesService],
})
export class PublicVehiclesModule {}
