import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminLeadsController } from './admin-leads.controller.js';
import { LeadsService } from './leads.service.js';

/** Staff side of leads. The public quote and contact forms stay in `public/leads`. */
@Module({
  imports: [AuthModule],
  controllers: [AdminLeadsController],
  providers: [LeadsService],
})
export class LeadsModule {}
