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
  tripRun: { select: { id: true, title: true } },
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
