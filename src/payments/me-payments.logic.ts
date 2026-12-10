import type { PaymentMethodValue } from './payments.logic.js';

/** What `/me/payments` reads for one payment: no note, no receiver, no run notes (AC-4). */
export type MyPaymentSource = {
  id: string;
  receiptNumber: string;
  amount: number;
  method: PaymentMethodValue;
  paidAt: Date;
  reference: string | null;
  tripRun: {
    title: string;
    quotation: { id: string; number: string; userId: string | null; deletedAt: Date | null } | null;
  };
};

export type MyPaymentView = {
  id: string;
  receiptNumber: string;
  amount: number;
  method: PaymentMethodValue;
  paidAt: string;
  reference: string | null;
  quotationId: string | null;
  quotationNumber: string | null;
  tripTitle: string;
};

/**
 * M5-03 AC-2, AC-3: one row of the customer's payments. The quotation is shown
 * only when it is hers and live, so the web's link to My quotes never 404s.
 */
export function toMyPayment(row: MyPaymentSource, customerId: string): MyPaymentView {
  const quotation = row.tripRun.quotation;
  const visible =
    quotation !== null && quotation.userId === customerId && quotation.deletedAt === null;
  return {
    id: row.id,
    receiptNumber: row.receiptNumber,
    amount: row.amount,
    method: row.method,
    paidAt: row.paidAt.toISOString(),
    reference: row.reference,
    quotationId: visible ? quotation.id : null,
    quotationNumber: visible ? quotation.number : null,
    tripTitle: row.tripRun.title,
  };
}
