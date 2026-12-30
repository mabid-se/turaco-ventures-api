import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { fromDateOnly, toDateOnly } from '../trip-runs/trip-run.mapper.js';
import { tripRunsCsvFileName, tripRunsReportCsv } from './trip-runs-report-csv.logic.js';
import {
  buildTripRunsReport,
  resolveReportRange,
  type ReportRange,
  type ReportRunInput,
  type TripRunsReport,
} from './trip-runs-report.logic.js';
import type { CategorySpend } from './trip-summary.logic.js';

export type CsvFile = { fileName: string; content: Buffer };

type SumRow = { tripRunId: string; _sum: { amount: number | null } };
type CategorySumRow = {
  categoryId: string;
  _sum?: { amount?: number | null };
  _count?: true | { _all?: number };
};
type Category = CategorySpend['category'];
/** Not archived, on a run in the range; fits both payments and expenses. */
type LiveRows = { deletedAt: null; tripRun: Prisma.TripRunWhereInput };

const RUN_SELECT = {
  id: true,
  number: true,
  title: true,
  status: true,
  startDate: true,
  endDate: true,
  customerName: true,
  quotation: { select: { total: true } },
} as const;

function sumsByRun(rows: SumRow[]): Map<string, number> {
  return new Map(rows.map((row) => [row.tripRunId, row._sum.amount ?? 0]));
}

function toCategorySpend(rows: CategorySumRow[], categories: Category[]): CategorySpend[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return rows.map((row) => ({
    category: byId.get(row.categoryId) as Category,
    amount: row._sum?.amount ?? 0,
    count: typeof row._count === 'object' ? (row._count._all ?? 0) : 0,
  }));
}

/** M6-06: the trip runs report for a date range, as JSON or as a CSV file. */
@Injectable()
export class TripRunsReportService {
  private readonly logger = new Logger(TripRunsReportService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** AC-1 to AC-6; a bad range is `400` with the field named (AC-9). */
  async report(input: ReportRange): Promise<TripRunsReport> {
    const resolved = resolveReportRange(input);
    if (!resolved.ok) {
      throw new BadRequestException({ message: 'Validation failed', errors: resolved.issues });
    }
    const { runs, categorySpend } = await this.load(resolved.range);
    return buildTripRunsReport({ range: resolved.range, runs, categorySpend });
  }

  /** AC-7: the same report as a file; one log line, never names or amounts. */
  async csv(input: ReportRange, actor: SessionUser): Promise<CsvFile> {
    const report = await this.report(input);
    this.logger.log(
      `Trip runs CSV by ${actor.id} for ${report.from} to ${report.to}: ${report.data.length} runs`,
    );
    return {
      fileName: tripRunsCsvFileName(report),
      content: Buffer.from(tripRunsReportCsv(report), 'utf8'),
    };
  }

  /**
   * One transaction, so the runs and their sums are read together. The
   * database adds up per run and per category; payment and expense rows are
   * never loaded. Archived runs, payments and expenses never count (AC-5).
   */
  private async load(
    range: ReportRange,
  ): Promise<{ runs: ReportRunInput[]; categorySpend: CategorySpend[] }> {
    const runWhere: Prisma.TripRunWhereInput = {
      deletedAt: null,
      startDate: { gte: fromDateOnly(range.from), lte: fromDateOnly(range.to) },
    };
    const live: LiveRows = { deletedAt: null, tripRun: runWhere };
    const [runs, received, spent, byCategory, categories] = await this.prisma.$transaction([
      this.prisma.tripRun.findMany({
        where: runWhere,
        orderBy: [{ startDate: 'asc' }, { title: 'asc' }, { id: 'asc' }],
        select: RUN_SELECT,
      }),
      this.sumByRun('payment', live),
      this.sumByRun('expense', live),
      this.prisma.expense.groupBy({
        by: ['categoryId'],
        where: live,
        orderBy: { categoryId: 'asc' },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.expenseCategory.findMany({ select: { id: true, name: true, isActive: true } }),
    ]);
    const receivedByRun = sumsByRun(received as SumRow[]);
    const spentByRun = sumsByRun(spent as SumRow[]);
    return {
      runs: runs.map((run) => ({
        id: run.id,
        number: run.number,
        title: run.title,
        status: run.status,
        startDate: toDateOnly(run.startDate),
        endDate: toDateOnly(run.endDate),
        customerName: run.customerName,
        expected: run.quotation?.total ?? null,
        received: receivedByRun.get(run.id) ?? 0,
        spent: spentByRun.get(run.id) ?? 0,
      })),
      categorySpend: toCategorySpend(byCategory, categories),
    };
  }

  /** The live amounts of each run, summed by the database. */
  private sumByRun(model: 'payment' | 'expense', where: LiveRows) {
    const args = {
      by: ['tripRunId'] as ['tripRunId'],
      where,
      orderBy: { tripRunId: 'asc' as const },
      _sum: { amount: true as const },
    };
    return model === 'payment'
      ? this.prisma.payment.groupBy(args)
      : this.prisma.expense.groupBy(args);
  }
}
