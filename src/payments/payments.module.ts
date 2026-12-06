import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { PaymentReceiptController } from './payment-receipt.controller.js';
import { PaymentReceiptService } from './payment-receipt.service.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';

/** Customer payments on trip runs, their receipt numbers (M6-03) and receipts (M6-04). */
@Module({
  imports: [AuditModule, AuthModule],
  controllers: [PaymentsController, PaymentReceiptController],
  providers: [PaymentsService, PaymentReceiptService],
})
export class PaymentsModule {}
