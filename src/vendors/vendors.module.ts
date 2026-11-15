import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminVendorsController } from './admin-vendors.controller.js';
import { VendorsService } from './vendors.service.js';

/** The staff vendor address book. Vendors never log in and are never public. */
@Module({
  imports: [AuthModule],
  controllers: [AdminVendorsController],
  providers: [VendorsService],
})
export class VendorsModule {}
