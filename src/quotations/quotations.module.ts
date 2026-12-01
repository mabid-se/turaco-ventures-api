import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminQuotationsController } from './admin-quotations.controller.js';
import { QuotationPdfController } from './quotation-pdf.controller.js';
import { QuotationPdfService } from './quotation-pdf.service.js';
import { QuotationStatusService } from './quotation-status.service.js';
import { QuotationsService } from './quotations.service.js';

/** Staff quotations (M4-03 to M4-05). Pricing rules live in the pure `pricing.ts`. */
@Module({
  imports: [AuthModule],
  controllers: [AdminQuotationsController, QuotationPdfController],
  providers: [QuotationsService, QuotationStatusService, QuotationPdfService],
})
export class QuotationsModule {}
