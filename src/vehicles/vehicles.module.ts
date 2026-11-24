import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminVehicleRatesController } from './admin-vehicle-rates.controller.js';
import { AdminVehiclesController } from './admin-vehicles.controller.js';
import { VehicleImagesService } from './vehicle-images.service.js';
import { VehicleRatesService } from './vehicle-rates.service.js';
import { VehiclesService } from './vehicles.service.js';

/** Staff vehicle management: vehicles, images and day rates (M3-04). */
@Module({
  imports: [AuthModule],
  controllers: [AdminVehiclesController, AdminVehicleRatesController],
  providers: [VehiclesService, VehicleImagesService, VehicleRatesService],
})
export class VehiclesModule {}
