import type { NumberedDay, PlanInclusion } from './quotation-plan.logic.js';

/**
 * M9-10 AC-9: what a customer reads on a quotation. The PDF, the share link and
 * "My quotes" all use these rules, so they always show the same content. Pure.
 */

export type QuotationContentSource = {
  number: string;
  travelStartDate: string | null;
  title: string | null;
  adults: number | null;
  children: number | null;
  days: readonly NumberedDay[];
  inclusions: readonly PlanInclusion[];
  items: ReadonlyArray<{ description: string }>;
  total: number;
};

export type DatedDay = NumberedDay & { date: string | null };
/** `isExact` is false when the total does not divide evenly ("about PKR 33,333"). */
export type PricePerPerson = { amount: number; isExact: boolean };

const DAY_MS = 24 * 60 * 60 * 1000;

function datePlus(start: string, days: number): string {
  return new Date(Date.parse(`${start}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** AC-8: an older quotation has no title of its own. */
export function shownTitle(source: Pick<QuotationContentSource, 'title' | 'number'>): string {
  return source.title ?? `Quotation ${source.number}`;
}

/** AC-5: the first day, also a Day 0, is the travel start date. */
export function datedDays(
  source: Pick<QuotationContentSource, 'days' | 'travelStartDate'>,
): DatedDay[] {
  const start = source.travelStartDate;
  return source.days.map((day, index) => ({
    dayNumber: day.dayNumber,
    date: start === null ? null : datePlus(start, index),
    title: day.title,
    details: day.details,
    meals: [...day.meals],
    overnightPlace: day.overnightPlace,
    travelTime: day.travelTime,
  }));
}

/** AC-8: with no included line written, the service names stand in for them. */
export function shownInclusions(
  source: Pick<QuotationContentSource, 'inclusions' | 'items'>,
): PlanInclusion[] {
  const lines = source.inclusions.map(({ kind, text }) => ({ kind, text }));
  if (lines.some((line) => line.kind === 'included')) return lines;
  const services = source.items.map(({ description }) => ({
    kind: 'included' as const,
    text: description,
  }));
  return [...services, ...lines];
}

/** `10 adults` and `2 children`; an unknown or zero count is left out. */
export function personCounts({
  adults,
  children,
}: Pick<QuotationContentSource, 'adults' | 'children'>): string[] {
  const counts: string[] = [];
  if (adults !== null) counts.push(adults === 1 ? '1 adult' : `${adults} adults`);
  if ((children ?? 0) > 0) counts.push(children === 1 ? '1 child' : `${children} children`);
  return counts;
}

/** Q2 A: only without children, because they may pay less. */
export function pricePerPerson(
  source: Pick<QuotationContentSource, 'adults' | 'children' | 'total'>,
): PricePerPerson | null {
  const { adults, children, total } = source;
  if (adults === null || (children ?? 0) > 0) return null;
  return { amount: Math.round(total / adults), isExact: total % adults === 0 };
}
