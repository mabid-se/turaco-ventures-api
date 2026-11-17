import { Injectable } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import { leadScope } from '../leads/leads.logic.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminDashboardResponseDto } from './dto/admin-dashboard-response.dto.js';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Live counts on every call; no cache. Quotations (M4) and trip runs (M6) are
   * 0 for now. `newLeads` follows the lead scope: everyone with `leads:read:all`
   * counts every new lead, `sales` counts only the leads assigned to them, and
   * roles with no lead access get 0 (M2-10, AC-10).
   */
  async getCounts(user: SessionUser): Promise<AdminDashboardResponseDto> {
    if (!hasPermission(user.role, 'leads:read')) {
      return { newLeads: 0, openQuotations: 0, upcomingTripRuns: 0 };
    }

    const scope = leadScope(user);
    const newLeads = await this.prisma.lead.count({
      where: {
        status: 'new',
        deletedAt: null,
        ...(scope.kind === 'assigned' ? { assignedToId: scope.userId } : {}),
      },
    });
    return { newLeads, openQuotations: 0, upcomingTripRuns: 0 };
  }
}
