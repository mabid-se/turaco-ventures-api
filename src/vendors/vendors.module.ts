import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminVendorBankAccountsController } from './admin-vendor-bank-accounts.controller.js';
import { AdminVendorsController } from './admin-vendors.controller.js';
import { VendorBankAccountsService } from './vendor-bank-accounts.service.js';
import { VendorsService } from './vendors.service.js';

/** The staff vendor address book. Vendors never log in and are never public. */
@Module({
  imports: [AuthModule],
  controllers: [AdminVendorsController, AdminVendorBankAccountsController],
  providers: [VendorsService, VendorBankAccountsService],
})
export class VendorsModule {}
