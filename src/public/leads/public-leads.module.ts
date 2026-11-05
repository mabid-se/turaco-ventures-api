import { Module } from '@nestjs/common';
import { AppConfigModule } from '../../config/config.module.js';
import { TurnstileVerifier } from '../../common/turnstile/turnstile.service.js';
import { LeadDuplicatesService } from './lead-duplicates.service.js';
import { LeadReferencesService } from './lead-references.service.js';
import { PublicLeadsController } from './public-leads.controller.js';
import { PublicLeadsService } from './public-leads.service.js';

/** Public quote and contact forms. `PrismaService` is global. */
@Module({
  imports: [AppConfigModule],
  controllers: [PublicLeadsController],
  providers: [PublicLeadsService, TurnstileVerifier, LeadReferencesService, LeadDuplicatesService],
})
export class PublicLeadsModule {}
