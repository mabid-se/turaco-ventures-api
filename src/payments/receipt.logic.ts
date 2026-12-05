import { COMPANY, type CompanyDetails } from '../common/company/company.constants.js';
import { formatDate } from '../common/format/format-date.logic.js';
import { formatPkr } from '../common/format/format-pkr.logic.js';
import { paymentTotals, type PaymentMethodValue } from './payments.logic.js';

/**
 * M6-04: turns a saved payment into the words its receipt prints. Pure, so the
 * content rules are unit tested; the PDF template only lays the words out.
 * Only the fields in `ReceiptSource` are read, so the payment note, costs and
 * the customer's contact details can never reach the receipt (AC-7).
 */

export type ReceiptSource = {
  receiptNumber: string;
  amount: number;
  method: PaymentMethodValue;
  paidAt: Date;
  reference: string | null;
  /** The trip run's own customer name. */
  customerName: string;
  tripTitle: string;
  /** `YYYY-MM-DD` */
  startDate: string;
  /** `YYYY-MM-DD` */
  endDate: string;
  /** The run's quotation total, or `null` for a run made from scratch. */
  expected: number | null;
  /** Live payments up to and including this one (Q2 A, see `paidUpTo`). */
  paidSoFar: number;
};

export type ReceiptRow = { label: string; value: string };

export type ReceiptPdfView = {
  company: Readonly<CompanyDetails>;
  title: string;
  receiptNumber: string;
  paidOn: string;
  customerName: string;
  tripTitle: string;
  tripDates: string;
  payment: ReceiptRow[];
  totals: ReceiptRow[];
};

/** The balance at this receipt: `null` without a quotation, `fullyPaid` at or below 0. */
export type ReceiptBalance = {
  expected: number | null;
  paidSoFar: number;
  balanceDue: number | null;
  fullyPaid: boolean;
};

export const METHOD_WORDS_EN: Record<PaymentMethodValue, string> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  mobile_wallet: 'Mobile wallet',
  cheque: 'Cheque',
  other: 'Other',
};

export function receiptFileName(receiptNumber: string): string {
  return `${receiptNumber}.pdf`;
}

/** A blank reference counts as none, so its row is left out (AC-4, AC-10). */
export function cleanReference(reference: string | null): string | null {
  const text = reference?.trim() ?? '';
  return text.length === 0 ? null : text;
}

export function tripDates(source: ReceiptSource, joiner: string): string {
  return `${formatDate(source.startDate)} ${joiner} ${formatDate(source.endDate)}`;
}

export function receiptBalance(source: ReceiptSource): ReceiptBalance {
  const { expected, received, balanceDue } = paymentTotals(source.expected, [source.paidSoFar]);
  return {
    expected,
    paidSoFar: received,
    balanceDue,
    fullyPaid: balanceDue !== null && balanceDue <= 0,
  };
}

type PaidPayment = { receiptNumber: string; paidAt: Date; amount: number };

/** True when `other` comes before `target` or is `target`: by `paidAt`, then receipt number. */
function countsAt(other: PaidPayment, target: PaidPayment): boolean {
  const diff = other.paidAt.getTime() - target.paidAt.getTime();
  return diff < 0 || (diff === 0 && other.receiptNumber <= target.receiptNumber);
}

/**
 * Q2 A: what the customer had paid when this receipt was given, so a receipt
 * printed again later still shows the same balance (AC-5).
 */
export function paidUpTo(target: PaidPayment, payments: readonly PaidPayment[]): number {
  return payments
    .filter((other) => countsAt(other, target))
    .reduce((sum, other) => sum + other.amount, 0);
}

function paymentRows(source: ReceiptSource): ReceiptRow[] {
  const rows: ReceiptRow[] = [
    { label: 'Amount', value: formatPkr(source.amount) },
    { label: 'Method', value: METHOD_WORDS_EN[source.method] },
  ];
  const reference = cleanReference(source.reference);
  if (reference !== null) {
    rows.push({ label: 'Reference', value: reference });
  }
  return rows;
}

/** AC-5, AC-6: trip total and balance only when the run has a quotation. */
function totalRows(source: ReceiptSource): ReceiptRow[] {
  const balance = receiptBalance(source);
  const paid = { label: 'Paid so far', value: formatPkr(balance.paidSoFar) };
  if (balance.expected === null || balance.balanceDue === null) {
    return [paid];
  }
  return [
    { label: 'Trip total', value: formatPkr(balance.expected) },
    paid,
    {
      label: 'Balance due',
      value: balance.fullyPaid ? 'Fully paid' : formatPkr(balance.balanceDue),
    },
  ];
}

export function buildReceiptPdfView(source: ReceiptSource): ReceiptPdfView {
  return {
    company: COMPANY,
    title: 'Payment receipt',
    receiptNumber: source.receiptNumber,
    paidOn: formatDate(source.paidAt),
    customerName: source.customerName,
    tripTitle: source.tripTitle,
    tripDates: tripDates(source, 'to'),
    payment: paymentRows(source),
    totals: totalRows(source),
  };
}
