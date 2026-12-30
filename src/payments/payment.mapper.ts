import type { AuditAction, AuditDraft, Snapshot } from '../audit/audit.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { PaymentDto } from './dto/payment-response.dto.js';

export const PAYMENT_SELECT = {
  id: true,
  receiptNumber: true,
  amount: true,
  method: true,
  paidAt: true,
  reference: true,
  note: true,
  createdAt: true,
  updatedAt: true,
  tripRun: { select: { id: true, number: true, title: true } },
  receivedBy: { select: { id: true, name: true } },
} as const satisfies Prisma.PaymentSelect;

export type PaymentRow = Prisma.PaymentGetPayload<{ select: typeof PAYMENT_SELECT }>;

/** M6-03: the response shape. */
export function toPayment(row: PaymentRow): PaymentDto {
  return {
    id: row.id,
    receiptNumber: row.receiptNumber,
    tripRun: row.tripRun,
    amount: row.amount,
    method: row.method,
    paidAt: row.paidAt.toISOString(),
    reference: row.reference,
    note: row.note,
    receivedBy: row.receivedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** M7-01 Q2 B: free text is audited only as "changed". */
const PAYMENT_MASKED = ['reference', 'note'] as const;

function paymentSnapshot(row: PaymentRow): Snapshot {
  return {
    amount: row.amount,
    method: row.method,
    paidAt: row.paidAt.toISOString(),
    reference: row.reference,
    note: row.note,
  };
}

/** M7-01: the audit entry for a payment; `before` is null on create, `after` on archive. */
export function paymentAuditDraft(
  action: AuditAction,
  actorId: string,
  before: PaymentRow | null,
  after: PaymentRow | null,
): AuditDraft {
  const row = (after ?? before) as PaymentRow;
  return {
    entity: 'payment',
    entityId: row.id,
    actorId,
    action,
    subject: `Payment ${row.receiptNumber}`,
    before: before === null ? null : paymentSnapshot(before),
    after: after === null ? null : paymentSnapshot(after),
    masked: PAYMENT_MASKED,
  };
}
