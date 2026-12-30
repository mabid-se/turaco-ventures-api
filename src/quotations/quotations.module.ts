import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AppConfigModule } from '../config/config.module.js';
import { AdminQuotationsController } from './admin-quotations.controller.js';
import { MeQuotesController } from './me-quotes.controller.js';
import { MeQuotesService } from './me-quotes.service.js';
import { QuotationPdfController } from './quotation-pdf.controller.js';
import { QuotationPdfService } from './quotation-pdf.service.js';
import { QuotationPhotoService } from './quotation-photo.service.js';
import { QuotationShareController } from './quotation-share.controller.js';
import { QuotationShareService } from './quotation-share.service.js';
import { QuotationStatusService } from './quotation-status.service.js';
import { QuotationWhatsappController } from './quotation-whatsapp.controller.js';
import { QuotationWhatsappService } from './quotation-whatsapp.service.js';
import { QuotationsService } from './quotations.service.js';

/** Staff quotations (M4-03 to M4-07). Pricing rules live in the pure `pricing.ts`. */
@Module({
  imports: [AuditModule, AuthModule, AppConfigModule],
  controllers: [
    AdminQuotationsController,
    QuotationPdfController,
    QuotationShareController,
    QuotationWhatsappController,
    MeQuotesController,
  ],
  providers: [
    QuotationsService,
    QuotationStatusService,
    QuotationPdfService,
    QuotationPhotoService,
    QuotationShareService,
    QuotationWhatsappService,
    MeQuotesService,
  ],
  // The receipt PDF has the same header photo (M9-11).
  exports: [QuotationPhotoService],
})
export class QuotationsModule {}
