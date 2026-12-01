import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminQuotationsController } from './admin-quotations.controller.js';
import { QuotationsService } from './quotations.service.js';

/** Staff quotations (M4-03). Pricing rules live in the pure `pricing.ts`. */
@Module({
  imports: [AuthModule],
  controllers: [AdminQuotationsController],
  providers: [QuotationsService],
})
export class QuotationsModule {}
