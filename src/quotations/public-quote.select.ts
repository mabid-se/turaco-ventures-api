import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import { buildPublicQuote, type PublicQuote } from './public-quote.logic.js';
import { PLAN_SELECT } from './quotation-plan.js';
import { toDateOnly } from './quotation.mapper.js';

/**
 * The customer-facing columns of a quotation (M4-06), shared by the share link
 * and the customer's own quotes (M5-01). Only these are read, so cost data
 * and service prices (M9-10 AC-9) never leave the database on these routes.
 */
export const PUBLIC_QUOTE_SELECT = {
  number: true,
  status: true,
  type: true,
  validUntil: true,
  travelStartDate: true,
  sentAt: true,
  decidedAt: true,
  total: true,
  notes: true,
  ...PLAN_SELECT,
  lead: { select: { name: true } },
  items: {
    orderBy: { position: 'asc' },
    select: { description: true },
  },
} as const;

type PublicQuoteRow = Omit<
  Parameters<typeof buildPublicQuote>[0],
  'customerName' | 'validUntil' | 'travelStartDate'
> & {
  lead: { name: string };
  validUntil: Date;
  travelStartDate: Date | null;
};

/** The public view of a row read with `PUBLIC_QUOTE_SELECT`, dated today in Pakistan. */
export function toPublicQuote(
  row: PublicQuoteRow,
  webUrl: string,
  now: Date = new Date(),
): PublicQuote {
  const { lead, validUntil, travelStartDate, ...rest } = row;
  return buildPublicQuote(
    {
      ...rest,
      customerName: lead.name,
      validUntil: toDateOnly(validUntil),
      travelStartDate: travelStartDate === null ? null : toDateOnly(travelStartDate),
    },
    toPakistanDateOnly(now),
    webUrl,
  );
}
