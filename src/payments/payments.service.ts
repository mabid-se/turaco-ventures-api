import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { SessionUser } from '../auth/auth.types.js';
import { PageQueryDto, resolvePage } from '../common/http/page-query.dto.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreatePaymentDto, UpdatePaymentDto } from './dto/payment-request.dto.js';
import type { PaymentDto, PaymentListDto } from './dto/payment-response.dto.js';
import { PAYMENT_SELECT, paymentAuditDraft, toPayment, type PaymentRow } from './payment.mapper.js';
import { runScope } from './payment-scope.js';
import {
  FUTURE_PAID_AT_MESSAGE,
  NOTHING_TO_CHANGE_MESSAGE,
  PAYMENT_NOT_FOUND_MESSAGE,
  TRIP_RUN_NOT_FOUND_MESSAGE,
  formatReceiptNumber,
  isPaidAtInFuture,
  paymentTotals,
  receiptNumberYear,
} from './payments.logic.js';

type Tx = Prisma.TransactionClient;

function validationFailed(field: string, message: string): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: [{ field, message }] });
}

/** The field names a PATCH sends, for the log line (never the values). */
function changedFields(dto: UpdatePaymentDto): string {
  return Object.entries(dto)
    .filter(([, value]) => value !== undefined)
    .map(([key]) => key)
    .join(',');
}

/**
 * The next `RC-YYYY-####` for the Pakistan year. Call it inside the transaction
 * that saves the payment: the upsert is one statement, so two saves queue on
 * the year's row, and a failed save rolls the number back (AC-3, AC-4).
 */
async function nextReceiptNumber(tx: Tx, at: Date): Promise<string> {
  const year = receiptNumberYear(at);
  const counter = await tx.receiptNumberCounter.upsert({
    where: { year },
    create: { year, lastSerial: 1 },
    update: { lastSerial: { increment: 1 } },
    select: { lastSerial: true },
  });
  return formatReceiptNumber(year, counter.lastSerial);
}

/** M6-03: money customers pay for trip runs, each with its own receipt number. */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(runId: string, query: PageQueryDto, actor: SessionUser): Promise<PaymentListDto> {
    const run = await this.prisma.tripRun.findFirst({
      where: { id: runId, ...runScope(actor) },
      select: { quotation: { select: { total: true } } },
    });
    if (run === null) {
      throw new NotFoundException(TRIP_RUN_NOT_FOUND_MESSAGE);
    }
    const { page, pageSize, skip, take } = resolvePage(query);
    const where: Prisma.PaymentWhereInput = { tripRunId: runId, deletedAt: null };
    const [total, rows, sum] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        select: PAYMENT_SELECT,
        orderBy: [{ paidAt: 'desc' }, { receiptNumber: 'desc' }],
        skip,
        take,
      }),
      this.prisma.payment.aggregate({ where, _sum: { amount: true } }),
    ]);
    return {
      data: rows.map(toPayment),
      meta: { page, pageSize, total },
      totals: paymentTotals(run.quotation?.total ?? null, [sum._sum.amount ?? 0]),
    };
  }

  async findOne(id: string, actor: SessionUser): Promise<PaymentDto> {
    return toPayment(await this.loadPayment(this.prisma, id, actor));
  }

  async create(runId: string, dto: CreatePaymentDto, actor: SessionUser): Promise<PaymentDto> {
    const now = new Date();
    const paidAt = this.readPaidAt(dto.paidAt, now) ?? now;
    const row = await this.prisma.$transaction(async (tx) => {
      const run = await tx.tripRun.findFirst({
        where: { id: runId, deletedAt: null },
        select: { id: true },
      });
      if (run === null) {
        throw new NotFoundException(TRIP_RUN_NOT_FOUND_MESSAGE);
      }
      const created = await tx.payment.create({
        data: {
          tripRunId: runId,
          receiptNumber: await nextReceiptNumber(tx, now),
          amount: dto.amount,
          method: dto.method,
          paidAt,
          reference: dto.reference ?? null,
          note: dto.note ?? null,
          receivedById: actor.id,
        },
        select: PAYMENT_SELECT,
      });
      await this.audit.record(tx, paymentAuditDraft('created', actor.id, null, created));
      return created;
    });
    this.logger.log(
      `Payment recorded id=${row.id} receipt=${row.receiptNumber} run=${runId} by=${actor.id}`,
    );
    return toPayment(row);
  }

  async update(id: string, dto: UpdatePaymentDto, actor: SessionUser): Promise<PaymentDto> {
    const fields = changedFields(dto);
    if (fields.length === 0) {
      throw validationFailed('amount', NOTHING_TO_CHANGE_MESSAGE);
    }
    const paidAt = this.readPaidAt(dto.paidAt, new Date());
    const row = await this.prisma.$transaction(async (tx) => {
      const current = await this.loadPayment(tx, id, actor);
      const updated = await tx.payment.update({
        where: { id },
        data: {
          amount: dto.amount,
          method: dto.method,
          paidAt,
          reference: dto.reference,
          note: dto.note,
        },
        select: PAYMENT_SELECT,
      });
      await this.audit.record(tx, paymentAuditDraft('updated', actor.id, current, updated));
      return updated;
    });
    this.logger.log(
      `Payment updated id=${id} receipt=${row.receiptNumber} run=${row.tripRun.id} fields=${fields} by=${actor.id}`,
    );
    return toPayment(row);
  }

  async archive(id: string, actor: SessionUser): Promise<void> {
    const row = await this.prisma.$transaction(async (tx) => {
      const current = await this.loadPayment(tx, id, actor);
      await tx.payment.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.audit.record(tx, paymentAuditDraft('archived', actor.id, current, null));
      return current;
    });
    this.logger.log(
      `Payment archived id=${id} receipt=${row.receiptNumber} run=${row.tripRun.id} by=${actor.id}`,
    );
  }

  /** A payment that is not archived, on a run that is not archived and that the caller may see. */
  private async loadPayment(db: Tx, id: string, actor: SessionUser): Promise<PaymentRow> {
    const row = await db.payment.findFirst({
      where: { id, deletedAt: null, tripRun: runScope(actor) },
      select: PAYMENT_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(PAYMENT_NOT_FOUND_MESSAGE);
    }
    return row;
  }

  private readPaidAt(value: string | undefined, now: Date): Date | undefined {
    if (value === undefined) {
      return undefined;
    }
    const paidAt = new Date(value);
    if (isPaidAtInFuture(paidAt, now)) {
      throw validationFailed('paidAt', FUTURE_PAID_AT_MESSAGE);
    }
    return paidAt;
  }
}
