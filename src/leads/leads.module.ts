import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LeadReferencesService } from '../public/leads/lead-references.service.js';
import { AdminLeadsController } from './admin-leads.controller.js';
import { LeadDetailsService } from './lead-details.service.js';
import { LeadUpdatesService } from './lead-updates.service.js';
import { LeadsService } from './leads.service.js';
import { ManualLeadsService } from './manual-leads.service.js';

/**
 * Staff side of leads. The public quote and contact forms stay in
 * `public/leads`; `LeadReferencesService` is shared with them (it only needs
 * the global `PrismaService`).
 */
@Module({
  imports: [AuthModule],
  controllers: [AdminLeadsController],
  providers: [
    LeadsService,
    LeadUpdatesService,
    ManualLeadsService,
    LeadDetailsService,
    LeadReferencesService,
  ],
})
export class LeadsModule {}
