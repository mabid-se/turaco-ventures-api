import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import {
  TRIP_RUN_NOT_FOUND_MESSAGE,
  checkRunAccess,
  isAssignedToRun,
} from '../expenses/expenses.logic.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LIVE_STAFF_USER_IDS, toDateOnly } from '../trip-runs/trip-run.mapper.js';
import type { TripRunSummaryDto } from './dto/trip-run-summary.dto.js';
import { tripSummary } from './trip-summary.logic.js';

const RUN_SELECT = {
  id: true,
  number: true,
  title: true,
  status: true,
  startDate: true,
  endDate: true,
  customerName: true,
  peopleCount: true,
  staff: LIVE_STAFF_USER_IDS,
  quotation: { select: { total: true } },
} as const;

/** M6-05 trip summary; the M6-06 range report is in TripRunsReportService. */
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async tripRunSummary(runId: string, actor: SessionUser): Promise<TripRunSummaryDto> {
    const live = { tripRunId: runId, deletedAt: null };
    // One transaction, so the run, its payments and its expenses are read together.
    const [run, payments, expenses] = await this.prisma.$transaction([
      this.prisma.tripRun.findFirst({ where: { id: runId, deletedAt: null }, select: RUN_SELECT }),
      this.prisma.payment.findMany({ where: live, select: { amount: true } }),
      this.prisma.expense.findMany({
        where: live,
        select: { amount: true, category: { select: { id: true, name: true, isActive: true } } },
      }),
    ]);
    if (run === null) {
      throw new NotFoundException(TRIP_RUN_NOT_FOUND_MESSAGE);
    }
    // Operations sees only the runs assigned to it, as for expenses (M6-02 Q1).
    const refusal = checkRunAccess({
      canSeeAllRuns: hasPermission(actor.role, 'expenses:read:all'),
      assigned: isAssignedToRun(run, actor.id),
    });
    if (refusal !== null) {
      throw new ForbiddenException(refusal);
    }
    const figures = tripSummary({
      expected: run.quotation?.total ?? null,
      paymentAmounts: payments.map((row) => row.amount),
      expenses,
      canSeePayments: hasPermission(actor.role, 'payments:read'),
    });
    return {
      tripRun: {
        id: run.id,
        number: run.number,
        title: run.title,
        status: run.status,
        startDate: toDateOnly(run.startDate),
        endDate: toDateOnly(run.endDate),
        customerName: run.customerName,
        peopleCount: run.peopleCount,
      },
      ...figures,
    };
  }
}
