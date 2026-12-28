import {
  COMPANY,
  QUOTATION_CLOSING,
  QUOTATION_SIGN_OFF,
  QUOTATION_WELCOME,
  quotationTerms,
  termsPage,
  type CompanyDetails,
} from '../common/company/company.constants.js';
import { formatDate } from '../common/format/format-date.logic.js';
import { formatPkr } from '../common/format/format-pkr.logic.js';
import {
  datedDays,
  pricePerPerson,
  shownInclusions,
  shownTitle,
  type DatedDay,
  type QuotationContentSource,
} from './quotation-content.logic.js';
import type { PlanInclusion } from './quotation-plan.logic.js';
import type { QuotationStatusValue } from './quotations.logic.js';

/**
 * M4-05, M9-10: turns a saved quotation into the words its PDF prints. Pure, so
 * the content rules are unit tested; the template only lays the words out.
 * Only the fields listed in the view are copied, so prices, cost, margin and
 * contact data can never reach the customer's document (AC-9).
 */

export type QuotationPdfSource = QuotationContentSource & {
  /** The shown status (M4-04): a sent quotation past its date is `expired`. */
  status: QuotationStatusValue;
  /** When it was sent, else now. */
  issuedAt: Date;
  validUntil: string;
  customerName: string;
  departureCity: string | null;
  notes: string | null;
};

export type LabelledText = { label: string; value: string };
export type TextLine = { bullet: boolean; text: string };
export type QuotationPdfDay = {
  number: string;
  title: string;
  date: string | null;
  lines: TextLine[];
  facts: LabelledText[];
};
/** `link` is the part of the text that opens a page. */
export type QuotationPdfTerm = { text: string; link: { text: string; url: string } | null };

export type QuotationPdfView = {
  company: Readonly<CompanyDetails>;
  number: string;
  statusLabel: string | null;
  issuedOn: string;
  title: string;
  guestDetails: LabelledText[];
  welcome: string;
  days: QuotationPdfDay[];
  included: string[];
  excluded: string[];
  total: string;
  /** Beside the total, one entry a line; empty when the persons are not known. */
  totalFor: string[];
  notes: TextLine[];
  terms: QuotationPdfTerm[];
  closing: string;
  signOff: string;
};

/** A sent quotation is the normal case, so it prints no label (M4-05 AC-8). */
const STATUS_LABELS: Record<QuotationStatusValue, string | null> = {
  draft: 'Draft',
  sent: null,
  accepted: 'Accepted',
  rejected: 'Rejected',
  expired: 'Expired',
};

export function quotationPdfFileName(number: string): string {
  return `${number}.pdf`;
}

/** Plain text as printed lines; "- " starts a bullet and empty lines go. */
function toTextLines(text: string): TextLine[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) =>
      line.startsWith('- ')
        ? { bullet: true, text: line.slice(2).trim() }
        : { bullet: false, text: line },
    );
}

/** Drops the details that are not known, so no empty label is printed (AC-6). */
function known(details: ReadonlyArray<{ label: string; value: string | null }>): LabelledText[] {
  return details.filter((detail): detail is LabelledText => (detail.value ?? '').length > 0);
}

function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function toDay(day: DatedDay): QuotationPdfDay {
  return {
    number: String(day.dayNumber),
    title: day.title,
    date: day.date === null ? null : formatDate(day.date),
    lines: toTextLines(day.details),
    facts: known([
      { label: 'Meals', value: sentenceCase(day.meals.join(', ')) },
      { label: 'Night in', value: day.overnightPlace },
      { label: 'Travel', value: day.travelTime },
    ]),
  };
}

/** `10 adults` and `2 children`; an unknown or zero count is left out. */
function personCounts({ adults, children }: QuotationPdfSource): string[] {
  const counts: string[] = [];
  if (adults !== null) counts.push(adults === 1 ? '1 adult' : `${adults} adults`);
  if ((children ?? 0) > 0) counts.push(children === 1 ? '1 child' : `${children} children`);
  return counts;
}

/** AC-6: who the total is for, and the price a person when everyone is an adult. */
function toTotalFor(source: QuotationPdfSource): string[] {
  const [first, second] = personCounts(source);
  if (first === undefined) return [];
  const price = pricePerPerson(source);
  if (price !== null) {
    return [`${price.isExact ? '' : 'about '}${formatPkr(price.amount)} a person`, `for ${first}`];
  }
  return second === undefined ? [`for ${first}`] : [`for ${first}`, `+ ${second}`];
}

function toTerms(webUrl: string): QuotationPdfTerm[] {
  const page = termsPage(webUrl);
  return quotationTerms(webUrl).map((text) => ({
    text,
    link: text.includes(page.text) ? page : null,
  }));
}

function textsOf(lines: readonly PlanInclusion[], kind: PlanInclusion['kind']): string[] {
  return lines.filter((line) => line.kind === kind).map((line) => line.text);
}

export function buildQuotationPdfView(
  source: QuotationPdfSource,
  webUrl: string,
): QuotationPdfView {
  const inclusions = shownInclusions(source);
  return {
    company: COMPANY,
    number: source.number,
    statusLabel: STATUS_LABELS[source.status],
    issuedOn: formatDate(source.issuedAt),
    title: shownTitle(source),
    guestDetails: known([
      { label: 'Guest', value: source.customerName },
      {
        label: 'Expected departure',
        value: source.travelStartDate === null ? null : formatDate(source.travelStartDate),
      },
      { label: 'Departing from', value: source.departureCity },
      { label: 'Persons', value: personCounts(source).join(' + ') },
      { label: 'Valid until', value: formatDate(source.validUntil) },
    ]),
    welcome: QUOTATION_WELCOME,
    days: datedDays(source).map(toDay),
    included: textsOf(inclusions, 'included'),
    excluded: textsOf(inclusions, 'excluded'),
    total: formatPkr(source.total),
    totalFor: toTotalFor(source),
    notes: toTextLines(source.notes ?? ''),
    terms: toTerms(webUrl),
    closing: QUOTATION_CLOSING,
    signOff: QUOTATION_SIGN_OFF,
  };
}
