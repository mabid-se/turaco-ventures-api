import {
  QUOTATION_CLOSING,
  QUOTATION_SIGN_OFF,
  QUOTATION_WELCOME,
  quotationTerms,
} from '../common/company/company.constants.js';
import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import {
  datedDays,
  pricePerPerson,
  shownInclusions,
  shownTitle,
  type DatedDay,
  type PricePerPerson,
  type QuotationContentSource,
} from './quotation-content.logic.js';
import { startsNightBefore, type PlanInclusion } from './quotation-plan.logic.js';
import { shownStatus, type QuotationStatusValue } from './quotations.logic.js';

/**
 * M4-06: what the public share link shows. Pure, so the content rules are unit
 * tested. Only the fields listed here are copied, so service prices (M9-10
 * AC-9), cost, margin, ids and contact data can never reach the public page
 * (AC-6), the same rule as the PDF.
 */

export const QUOTE_NOT_FOUND_MESSAGE = 'Quote not found';

/** 32 random bytes in base64url are always 43 of these characters (AC-2). */
const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

type QuotationTypeValue = 'trip' | 'hotel' | 'transport' | 'custom';

export type PublicQuoteItem = { description: string };

export type PublicQuoteSource = QuotationContentSource & {
  /** The saved status; the shown one is worked out here (AC-8). */
  status: QuotationStatusValue;
  type: QuotationTypeValue;
  validUntil: string;
  sentAt: Date | null;
  /** When it was marked accepted or rejected (M4-04); older rows may have none. */
  decidedAt: Date | null;
  customerName: string;
  departureCity: string | null;
  notes: string | null;
};

export type PublicQuote = {
  number: string;
  status: QuotationStatusValue;
  type: QuotationTypeValue;
  issuedOn: string;
  /** M4-14: the Pakistan day it was accepted or rejected, else null. */
  decidedOn: string | null;
  customerName: string;
  travelStartDate: string | null;
  validUntil: string;
  title: string;
  departureCity: string | null;
  adults: number | null;
  children: number | null;
  startsNightBefore: boolean;
  days: DatedDay[];
  inclusions: PlanInclusion[];
  items: PublicQuoteItem[];
  total: number;
  pricePerPerson: PricePerPerson | null;
  notes: string | null;
  welcome: string;
  closing: string;
  terms: string[];
};

/** A string that could be a share token; anything else is `404` without a lookup. */
export function isShareToken(value: string): boolean {
  return SHARE_TOKEN_PATTERN.test(value);
}

/** The web page that shows the quote (AC-1). */
export function quotationShareUrl(webUrl: string, token: string): string {
  return `${webUrl}/q/${token}`;
}

/** M4-14: only an accepted or rejected quotation has a decided day. */
function decidedOn(source: PublicQuoteSource): string | null {
  const decided = source.status === 'accepted' || source.status === 'rejected';
  return decided && source.decidedAt !== null ? toPakistanDateOnly(source.decidedAt) : null;
}

/**
 * The public view of a saved quotation; `today` is the Pakistan date. The issue
 * date is the Pakistan day it was sent, else today, as on the PDF.
 */
export function buildPublicQuote(
  source: PublicQuoteSource,
  today: string,
  webUrl: string,
): PublicQuote {
  const notes = source.notes?.trim() ?? '';
  return {
    number: source.number,
    status: shownStatus(source.status, source.validUntil, today),
    type: source.type,
    issuedOn: source.sentAt === null ? today : toPakistanDateOnly(source.sentAt),
    decidedOn: decidedOn(source),
    customerName: source.customerName,
    travelStartDate: source.travelStartDate,
    validUntil: source.validUntil,
    title: shownTitle(source),
    departureCity: source.departureCity,
    adults: source.adults,
    children: source.children,
    startsNightBefore: startsNightBefore(source.days),
    days: datedDays(source),
    inclusions: shownInclusions(source),
    items: source.items.map(({ description }) => ({ description })),
    total: source.total,
    pricePerPerson: pricePerPerson(source),
    notes: notes.length === 0 ? null : notes,
    welcome: QUOTATION_WELCOME,
    closing: `${QUOTATION_CLOSING}\n${QUOTATION_SIGN_OFF}`,
    terms: quotationTerms(webUrl),
  };
}
