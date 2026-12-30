import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { STAFF_ROLES, hasPermission } from '../auth/permissions.js';
import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import type { UserRole } from '../generated/prisma/client.js';
import { leadScopeWhere } from '../leads/lead-filters.js';
import { leadScope, pakistanDayRange, type LeadScope } from '../leads/leads.logic.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { DashboardInsightsQueryDto } from './dto/dashboard-insights-query.dto.js';
import type { DashboardInsightsResponseDto } from './dto/dashboard-insights-response.dto.js';
import { resolvePeriod, type Period } from './insights-period.logic.js';
import { buildInsights, type InsightLead, type InsightPerson } from './insights.logic.js';

/** Staff who can hold leads (today sales, admin and super admin), from the permission matrix. */
const LEAD_HOLDER_ROLES = STAFF_ROLES.filter((role) => hasPermission(role, 'leads:update'));

const PERSON_SELECT = { id: true, name: true, image: true } as const;

/**
 * Dashboard insights (M4-08). Loads the period's leads, scoped like the leads
 * list (decision 32), and leaves every count to `insights.logic.ts`. Live on
 * every call; the business has few enough leads that one query is enough.
 */
@Injectable()
export class DashboardInsightsService {
  private readonly logger = new Logger(DashboardInsightsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getInsights(
    user: SessionUser,
    query: DashboardInsightsQueryDto,
  ): Promise<DashboardInsightsResponseDto> {
    const resolved = resolvePeriod(query, toPakistanDateOnly(new Date()));
    if (!resolved.ok) {
      throw new BadRequestException({ message: 'Validation failed', errors: resolved.issues });
    }
    const { period } = resolved;
    const scope = leadScope(user);
    const leads = await this.loadLeads(period, scope);
    const people = await this.loadPeople(leads, scope);

    this.logger.log(
      `Dashboard insights by ${user.id} (${user.role}) for ${period.from} to ${period.to}`,
    );
    return buildInsights({ period, leads, people, showTopPerson: scope.kind === 'all' });
  }

  /** Deleted and invalid leads never count (AC-4); quotations only when not archived. */
  private async loadLeads(period: Period, scope: LeadScope): Promise<InsightLead[]> {
    const rows = await this.prisma.lead.findMany({
      where: {
        deletedAt: null,
        status: { not: 'invalid' },
        createdAt: {
          gte: pakistanDayRange(period.from).startUtc,
          lte: pakistanDayRange(period.to).endUtc,
        },
        ...leadScopeWhere(scope),
      },
      select: {
        createdAt: true,
        status: true,
        source: true,
        city: true,
        tripId: true,
        assignedToId: true,
        trip: { select: { slug: true, title: true } },
        quotations: { where: { deletedAt: null }, select: { status: true, sentAt: true } },
      },
    });
    return rows.map(({ trip, ...row }) => ({
      ...row,
      tripSlug: trip?.slug ?? null,
      tripTitle: trip?.title ?? null,
    }));
  }

  /**
   * Sales see only themselves. Everyone else sees each assignee of the
   * period (even if deactivated since) plus every active lead holder.
   */
  private async loadPeople(leads: InsightLead[], scope: LeadScope): Promise<InsightPerson[]> {
    const where =
      scope.kind === 'assigned'
        ? { id: scope.userId }
        : {
            OR: [
              { id: { in: assigneeIds(leads) } },
              { isActive: true, role: { in: LEAD_HOLDER_ROLES as UserRole[] } },
            ],
          };
    const users = await this.prisma.user.findMany({ where, select: PERSON_SELECT });
    return users.map((person) => ({ userId: person.id, name: person.name, image: person.image }));
  }
}

function assigneeIds(leads: InsightLead[]): string[] {
  const ids = leads.map((lead) => lead.assignedToId).filter((id): id is string => id !== null);
  return [...new Set(ids)];
}
