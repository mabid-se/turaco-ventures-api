import type { Prisma } from '../generated/prisma/client.js';
import { toDateOnly } from '../trip-runs/trip-run.mapper.js';
import type { ExpenseDto } from './dto/expense-response.dto.js';
import { expenseEditableUntil } from './expenses.logic.js';

export const EXPENSE_SELECT = {
  id: true,
  amount: true,
  paymentMethod: true,
  spentAt: true,
  note: true,
  receiptUrl: true,
  addedById: true,
  createdAt: true,
  updatedAt: true,
  tripRun: { select: { id: true, title: true, endDate: true, createdById: true } },
  category: { select: { id: true, name: true, isActive: true } },
  addedBy: { select: { id: true, name: true, image: true } },
} as const satisfies Prisma.ExpenseSelect;

export type ExpenseRow = Prisma.ExpenseGetPayload<{ select: typeof EXPENSE_SELECT }>;

/** M6-02: the response shape. `editableUntil` follows the run's current end date. */
export function toExpense(row: ExpenseRow): ExpenseDto {
  return {
    id: row.id,
    tripRun: { id: row.tripRun.id, title: row.tripRun.title },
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
