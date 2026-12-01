import {
  COMPANY,
  QUOTATION_TERMS,
  type CompanyDetails,
} from '../common/company/company.constants.js';
import { formatDate } from '../common/format/format-date.logic.js';
import { formatPkr } from '../common/format/format-pkr.logic.js';
import type { QuotationStatusValue } from './quotations.logic.js';

/**
 * M4-05: turns a saved quotation into the words its PDF prints. Pure, so the
 * content rules are unit tested; the template only lays the words out.
 * Only the fields listed in the view are copied, so cost, margin and contact
 * data can never reach the customer's document (AC-6).
 */

export type QuotationPdfLineSource = {
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type QuotationPdfSource = {
  number: string;
  /** The shown status (M4-04): a sent quotation past its date is `expired`. */
  status: QuotationStatusValue;
  type: 'trip' | 'hotel' | 'transport' | 'custom';
  /** When it was sent, else now. */
  issuedAt: Date;
  validUntil: string;
  travelStartDate: string | null;
  customerName: string;
  notes: string | null;
  items: readonly QuotationPdfLineSource[];
  subtotal: number;
  discount: number;
  total: number;
};

export type QuotationPdfLine = {
  description: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
};

export type QuotationPdfTotal = { label: string; amount: string };

export type QuotationPdfView = {
  company: Readonly<CompanyDetails>;
  number: string;
  statusLabel: string | null;
  issuedOn: string;
  customerName: string;
  typeLabel: string;
  travelStart: string | null;
  validUntil: string;
  lines: QuotationPdfLine[];
  totals: QuotationPdfTotal[];
  notes: string | null;
  terms: readonly string[];
};

/** A sent quotation is the normal case, so it prints no label (AC-8). */
const STATUS_LABELS: Record<QuotationStatusValue, string | null> = {
  draft: 'Draft',
  sent: null,
  accepted: 'Accepted',
  rejected: 'Rejected',
  expired: 'Expired',
};

const TYPE_LABELS: Record<QuotationPdfSource['type'], string> = {
  trip: 'Trip',
  hotel: 'Hotel',
  transport: 'Transport',
  custom: 'Custom',
};

export function quotationPdfFileName(number: string): string {
  return `${number}.pdf`;
}

function toLine(item: QuotationPdfLineSource): QuotationPdfLine {
  return {
    description: item.description,
    quantity: String(item.quantity),
    unitPrice: formatPkr(item.unitPrice),
    lineTotal: formatPkr(item.lineTotal),
  };
}

/** The saved totals, never recalculated (AC-5); a zero discount is left out. */
function toTotals(source: QuotationPdfSource): QuotationPdfTotal[] {
  const totals: QuotationPdfTotal[] = [{ label: 'Subtotal', amount: formatPkr(source.subtotal) }];
  if (source.discount > 0) {
    totals.push({ label: 'Discount', amount: `- ${formatPkr(source.discount)}` });
  }
  totals.push({ label: 'Total', amount: formatPkr(source.total) });
  return totals;
}

export function buildQuotationPdfView(source: QuotationPdfSource): QuotationPdfView {
  const notes = source.notes?.trim() ?? '';
  return {
    company: COMPANY,
    number: source.number,
    statusLabel: STATUS_LABELS[source.status],
    issuedOn: formatDate(source.issuedAt),
    customerName: source.customerName,
    typeLabel: TYPE_LABELS[source.type],
    travelStart: source.travelStartDate === null ? null : formatDate(source.travelStartDate),
    validUntil: `Valid until ${formatDate(source.validUntil)}`,
    lines: source.items.map(toLine),
    totals: toTotals(source),
    notes: notes.length === 0 ? null : notes,
    terms: QUOTATION_TERMS,
  };
}
