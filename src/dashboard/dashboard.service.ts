import { Injectable } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import { leadScopeWhere } from '../leads/lead-filters.js';
import { leadScope } from '../leads/leads.logic.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { openQuotationsWhere } from '../quotations/quotation-queries.js';
import type { AdminDashboardResponseDto } from './dto/admin-dashboard-response.dto.js';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Live counts on every call; no cache.
   * `newLeads` follows the lead scope: everyone with `leads:read:all` counts
   * every new lead, `sales` counts only the leads assigned to them, and roles
   * with no lead access get 0 (M2-10, AC-10). `openQuotations` (M4-04 Q5 A)
   * counts sent quotations not yet expired, scoped like the quotation list.
   */
  async getCounts(user: SessionUser): Promise<AdminDashboardResponseDto> {
    const today = toPakistanDateOnly(new Date());
    const [newLeads, openQuotations, upcomingTripRuns] = await Promise.all([
      this.countNewLeads(user),
      this.prisma.quotation.count({ where: openQuotationsWhere(user, today) }),
      // M6-01 AC-9: planned runs starting today or later (Pakistan date), the same for every role.
      this.prisma.tripRun.count({
        where: {
          status: 'planned',
          deletedAt: null,
          startDate: { gte: new Date(`${today}T00:00:00.000Z`) },
        },
      }),
    ]);
    return { newLeads, openQuotations, upcomingTripRuns };
  }

  private async countNewLeads(user: SessionUser): Promise<number> {
    if (!hasPermission(user.role, 'leads:read')) {
      return 0;
    }
    return this.prisma.lead.count({
      where: { status: 'new', deletedAt: null, ...leadScopeWhere(leadScope(user)) },
    });
  }
}
