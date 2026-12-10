import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { MePaymentsController } from './me-payments.controller.js';
import { MePaymentsService } from './me-payments.service.js';
import { PaymentReceiptController } from './payment-receipt.controller.js';
import { PaymentReceiptService } from './payment-receipt.service.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';

/**
 * Customer payments on trip runs, their receipt numbers (M6-03), receipts
 * (M6-04) and the customer's own payments and receipts at /me (M5-03).
 */
@Module({
  imports: [AuditModule, AuthModule],
  controllers: [PaymentsController, PaymentReceiptController, MePaymentsController],
  providers: [PaymentsService, PaymentReceiptService, MePaymentsService],
})
export class PaymentsModule {}
