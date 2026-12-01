import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminQuotationsController } from './admin-quotations.controller.js';
import { QuotationStatusService } from './quotation-status.service.js';
import { QuotationsService } from './quotations.service.js';

/** Staff quotations (M4-03, M4-04). Pricing rules live in the pure `pricing.ts`. */
@Module({
  imports: [AuthModule],
  controllers: [AdminQuotationsController],
  providers: [QuotationsService, QuotationStatusService],
})
export class QuotationsModule {}
