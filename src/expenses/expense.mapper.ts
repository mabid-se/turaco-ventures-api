import type { AuditAction, AuditDraft, Snapshot } from '../audit/audit.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { LIVE_STAFF_USER_IDS, toDateOnly } from '../trip-runs/trip-run.mapper.js';
import type { ExpenseDto } from './dto/expense-response.dto.js';
import { expenseEditableUntil } from './expenses.logic.js';

export const EXPENSE_SELECT = {
  id: true,
  number: true,
  amount: true,
  paymentMethod: true,
  spentAt: true,
  note: true,
  receiptUrl: true,
  addedById: true,
  createdAt: true,
  updatedAt: true,
  tripRun: {
    select: { id: true, number: true, title: true, endDate: true, staff: LIVE_STAFF_USER_IDS },
  },
  category: { select: { id: true, name: true, isActive: true } },
  addedBy: { select: { id: true, name: true, image: true } },
} as const satisfies Prisma.ExpenseSelect;

export type ExpenseRow = Prisma.ExpenseGetPayload<{ select: typeof EXPENSE_SELECT }>;

/** M6-02: the response shape. `editableUntil` follows the run's current end date. */
export function toExpense(row: ExpenseRow): ExpenseDto {
  return {
    id: row.id,
    number: row.number,
    tripRun: { id: row.tripRun.id, number: row.tripRun.number, title: row.tripRun.title },
    amount: row.amount,
    category: row.category,
    paymentMethod: row.paymentMethod,
    spentAt: row.spentAt.toISOString(),
    note: row.note,
    receiptUrl: row.receiptUrl,
    addedBy: row.addedBy,
    editableUntil: expenseEditableUntil(toDateOnly(row.tripRun.endDate)).toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** M7-01 Q2 B: free text and the receipt photo are audited only as "changed". */
const EXPENSE_MASKED = ['note', 'receiptUrl'] as const;

function expenseSnapshot(row: ExpenseRow): Snapshot {
  return {
    amount: row.amount,
    category: row.category.name,
    paymentMethod: row.paymentMethod,
    spentAt: row.spentAt.toISOString(),
    note: row.note,
    receiptUrl: row.receiptUrl,
  };
}

/** M7-01: the audit entry for an expense; `before` is null on create, `after` on archive. */
export function expenseAuditDraft(
  action: AuditAction,
  actorId: string,
  before: ExpenseRow | null,
  after: ExpenseRow | null,
): AuditDraft {
  const row = (after ?? before) as ExpenseRow;
  return {
    entity: 'expense',
    entityId: row.id,
    actorId,
    action,
    subject: `${row.category.name} expense`,
    before: before === null ? null : expenseSnapshot(before),
    after: after === null ? null : expenseSnapshot(after),
    masked: EXPENSE_MASKED,
  };
}
