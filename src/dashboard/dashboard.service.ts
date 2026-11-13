import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminDashboardResponseDto } from './dto/admin-dashboard-response.dto.js';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /** Live counts on every call; no cache. Quotations (M4) and trip runs (M6) are 0 for now. */
  async getCounts(): Promise<AdminDashboardResponseDto> {
    const newLeads = await this.prisma.lead.count({
      where: { status: 'new', deletedAt: null },
    });
    return { newLeads, openQuotations: 0, upcomingTripRuns: 0 };
  }
}
