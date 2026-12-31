import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import { resolvePage } from '../common/http/page-query.dto.js';
import { nextExpenseNumber } from '../common/numbering/next-yearly-number.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LIVE_STAFF_USER_IDS, toDateOnly } from '../trip-runs/trip-run.mapper.js';
import type { FileLinkDto } from '../uploads/dto/file-link.dto.js';
import type { PresignUploadResponseDto } from '../uploads/dto/presign-upload-response.dto.js';
import { ReceiptFilesService } from '../uploads/receipt-files.service.js';
import { receiptKeyOf } from '../uploads/uploads.logic.js';
import type {
  CreateExpenseDto,
  ListExpensesQueryDto,
  PresignReceiptDto,
  UpdateExpenseDto,
} from './dto/expense-request.dto.js';
import type { ExpenseDto, ExpenseListDto } from './dto/expense-response.dto.js';
import { EXPENSE_SELECT, expenseAuditDraft, toExpense, type ExpenseRow } from './expense.mapper.js';
import {
  EXPENSE_NOT_FOUND_MESSAGE,
  FUTURE_SPENT_AT_MESSAGE,
  INACTIVE_CATEGORY_MESSAGE,
  NO_RECEIPT_MESSAGE,
  NOTHING_TO_CHANGE_MESSAGE,
  RECEIPT_URL_MESSAGE,
  TRIP_RUN_NOT_FOUND_MESSAGE,
  checkExpenseEdit,
  checkRunAccess,
  expenseDays,
  expenseEditableUntil,
  isAssignedToRun,
  isSpentAtInFuture,
  pakistanDayEnd,
  pakistanDayStart,
} from './expenses.logic.js';

type Tx = Prisma.TransactionClient;
type RunForAccess = { staff: Array<{ userId: string }> };

function validationFailed(field: string, message: string): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: [{ field, message }] });
}

function spentAtWhere(query: ListExpensesQueryDto): Prisma.ExpenseWhereInput {
  if (query.from === undefined && query.to === undefined) {
    return {};
  }
  return {
    spentAt: {
      ...(query.from === undefined ? {} : { gte: pakistanDayStart(query.from) }),
      ...(query.to === undefined ? {} : { lt: pakistanDayEnd(query.to) }),
    },
  };
}

/** The field names a PATCH sends, for the log line (never the values). */
function changedFields(dto: UpdateExpenseDto): string {
  return Object.entries(dto)
    .filter(([, value]) => value !== undefined)
    .map(([key]) => key)
    .join(',');
}

/**
 * M6-02: expenses on trip runs. Accounts and the super admin work on every run;
 * operations only on runs assigned to it, editing its own rows within the window.
 */
@Injectable()
export class ExpensesService {
  private readonly logger = new Logger(ExpensesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly receipts: ReceiptFilesService,
    private readonly audit: AuditService,
  ) {}

  async list(
    runId: string,
    query: ListExpensesQueryDto,
    actor: SessionUser,
  ): Promise<ExpenseListDto> {
    await this.openRun(this.prisma, runId, actor);
    const { page, pageSize, skip, take } = resolvePage(query);
    const where: Prisma.ExpenseWhereInput = {
      tripRunId: runId,
      deletedAt: null,
      categoryId: query.categoryId,
      paymentMethod: query.paymentMethod,
      ...spentAtWhere(query),
    };
    // M6-02b: the days cover every matching row, read in the same transaction as the page.
    const [total, rows, all] = await this.prisma.$transaction([
      this.prisma.expense.count({ where }),
      this.prisma.expense.findMany({
        where,
        select: EXPENSE_SELECT,
        orderBy: [{ spentAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.expense.findMany({ where, select: { spentAt: true, amount: true } }),
    ]);
    return { data: rows.map(toExpense), meta: { page, pageSize, total }, days: expenseDays(all) };
  }

  async findOne(id: string, actor: SessionUser): Promise<ExpenseDto> {
    const row = await this.loadExpense(this.prisma, id);
    this.checkAccess(row.tripRun, actor);
    return toExpense(row);
  }

  async create(runId: string, dto: CreateExpenseDto, actor: SessionUser): Promise<ExpenseDto> {
    const spentAt = this.readSpentAt(dto.spentAt) ?? new Date();
    this.checkReceipt(dto.receiptUrl);
    const row = await this.prisma.$transaction(async (tx) => {
      await this.openRun(tx, runId, actor);
      await this.checkActiveCategory(tx, dto.categoryId);
      const created = await tx.expense.create({
        data: {
          number: await nextExpenseNumber(tx),
          tripRunId: runId,
          categoryId: dto.categoryId,
          amount: dto.amount,
          paymentMethod: dto.paymentMethod,
          spentAt,
          note: dto.note ?? null,
          receiptUrl: dto.receiptUrl ?? null,
          addedById: actor.id,
        },
        select: EXPENSE_SELECT,
      });
      await this.audit.record(tx, expenseAuditDraft('created', actor.id, null, created));
      return created;
    });
    this.logger.log(`Expense added id=${row.id} run=${runId} by=${actor.id}`);
    return toExpense(row);
  }

  async update(id: string, dto: UpdateExpenseDto, actor: SessionUser): Promise<ExpenseDto> {
    const fields = changedFields(dto);
    if (fields.length === 0) {
      throw validationFailed('amount', NOTHING_TO_CHANGE_MESSAGE);
    }
    const spentAt = this.readSpentAt(dto.spentAt);
    const row = await this.prisma.$transaction(async (tx) => {
      const current = await this.loadExpense(tx, id);
      this.checkAccess(current.tripRun, actor);
      this.checkEdit(current, actor);
      const receiptUrl = this.changedReceipt(dto.receiptUrl, current.receiptUrl);
      if (dto.categoryId !== undefined && dto.categoryId !== current.category.id) {
        await this.checkActiveCategory(tx, dto.categoryId);
      }
      const updated = await tx.expense.update({
        where: { id },
        data: {
          amount: dto.amount,
          categoryId: dto.categoryId,
          paymentMethod: dto.paymentMethod,
          spentAt,
          note: dto.note,
          receiptUrl,
        },
        select: EXPENSE_SELECT,
      });
      await this.audit.record(tx, expenseAuditDraft('updated', actor.id, current, updated));
      return updated;
    });
    this.logger.log(
      `Expense updated id=${id} run=${row.tripRun.id} fields=${fields} by=${actor.id}`,
    );
    return toExpense(row);
  }

  async archive(id: string, actor: SessionUser): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.loadExpense(tx, id);
      // Only one of two archives at the same moment changes the row and is audited.
      const { count } = await tx.expense.updateMany({
        where: { id, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (count === 0) {
        throw new NotFoundException(EXPENSE_NOT_FOUND_MESSAGE);
      }
      await this.audit.record(tx, expenseAuditDraft('archived', actor.id, current, null));
    });
    this.logger.log(`Expense archived id=${id} by=${actor.id}`);
  }

  /** Q4: a short-lived link for one receipt photo in the `expense` folder. */
  presignReceipt(dto: PresignReceiptDto, actor: SessionUser): Promise<PresignUploadResponseDto> {
    return this.receipts.presign(dto, actor);
  }

  /** M9-09: a 5-minute link to the photo, for whoever may open the expense. */
  async receiptLink(id: string, actor: SessionUser): Promise<FileLinkDto> {
    const row = await this.loadExpense(this.prisma, id);
    this.checkAccess(row.tripRun, actor);
    if (row.receiptUrl === null) throw new NotFoundException(NO_RECEIPT_MESSAGE);
    const link = await this.receipts.link(row.receiptUrl);
    this.logger.log(`Receipt link given expense=${id} by=${actor.id}`);
    return link;
  }

  /** The run must exist and be open to the caller (AC-6, AC-10). */
  private async openRun(db: Tx, runId: string, actor: SessionUser): Promise<RunForAccess> {
    const run = await db.tripRun.findFirst({
      where: { id: runId, deletedAt: null },
      select: { staff: LIVE_STAFF_USER_IDS },
    });
    if (run === null) {
      throw new NotFoundException(TRIP_RUN_NOT_FOUND_MESSAGE);
    }
    this.checkAccess(run, actor);
    return run;
  }

  private checkAccess(run: RunForAccess, actor: SessionUser): void {
    const refusal = checkRunAccess({
      canSeeAllRuns: hasPermission(actor.role, 'expenses:read:all'),
      assigned: isAssignedToRun(run, actor.id),
    });
    if (refusal !== null) {
      throw new ForbiddenException(refusal);
    }
  }

  private checkEdit(current: ExpenseRow, actor: SessionUser): void {
    const refusal = checkExpenseEdit({
      canEditAll: hasPermission(actor.role, 'expenses:update:all'),
      actorId: actor.id,
      addedById: current.addedById,
      editableUntil: expenseEditableUntil(toDateOnly(current.tripRun.endDate)),
      now: new Date(),
    });
    if (refusal !== null) {
      throw new ForbiddenException(refusal);
    }
  }

  /** An expense that is not archived, on a run that is not archived. */
  private async loadExpense(db: Tx, id: string): Promise<ExpenseRow> {
    const row = await db.expense.findFirst({
      where: { id, deletedAt: null, tripRun: { deletedAt: null } },
      select: EXPENSE_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(EXPENSE_NOT_FOUND_MESSAGE);
    }
    return row;
  }

  private async checkActiveCategory(db: Tx, categoryId: string): Promise<void> {
    const category = await db.expenseCategory.findUnique({
      where: { id: categoryId },
      select: { isActive: true },
    });
    if (category?.isActive !== true) {
      throw validationFailed('categoryId', INACTIVE_CATEGORY_MESSAGE);
    }
  }

  private readSpentAt(value: string | undefined): Date | undefined {
    if (value === undefined) {
      return undefined;
    }
    const spentAt = new Date(value);
    if (isSpentAtInFuture(spentAt, new Date())) {
      throw validationFailed('spentAt', FUTURE_SPENT_AT_MESSAGE);
    }
    return spentAt;
  }

  /**
   * M9-09: the same photo keeps its saved address, so a form opened before the
   * photo moved to the private bucket cannot bring the old address back.
   */
  private changedReceipt(sent: string | null | undefined, saved: string | null) {
    if (typeof sent !== 'string') return sent;
    if (saved !== null && receiptKeyOf(sent) === receiptKeyOf(saved)) return undefined;
    this.checkReceipt(sent);
    return sent;
  }

  /** Q4: only a file from our own receipt upload link; `null` clears it. */
  private checkReceipt(url: string | null | undefined): void {
    if (typeof url === 'string' && !this.receipts.isReceiptUrl(url)) {
      throw validationFailed('receiptUrl', RECEIPT_URL_MESSAGE);
    }
  }
}
