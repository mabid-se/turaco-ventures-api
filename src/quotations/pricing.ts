/**
 * Quotation pricing (M4-02, section 10). Pure: no Nest, no Prisma, no clock.
 *
 * The caller passes in the lines with their rates (or trip prices), the
 * discount and the dates; this file works out every line total, the subtotal,
 * the total and, for the owner only, the cost and margin. Money is whole PKR.
 */

import { formatDate } from '../common/format/format-date.logic.js';

/** A hotel or vehicle rate; empty dates mean "always valid". */
export type PricedRate = {
  validFrom: string | null;
  validTo: string | null;
  price: number;
  costPrice: number | null;
};

export type HotelLineInput = {
  kind: 'hotel';
  name: string;
  rooms: number;
  nights: number;
  rates: readonly PricedRate[];
  unitPrice?: number;
};

export type VehicleLineInput = {
  kind: 'vehicle';
  name: string;
  vehicles: number;
  days: number;
  rates: readonly PricedRate[];
  unitPrice?: number;
};

export type TripLineInput = {
  kind: 'trip';
  name: string;
  adults: number;
  children: number;
  basePrice: number;
  departurePrice: number | null;
  unitPrice?: number;
  childUnitPrice?: number;
};

export type ExtraLineInput = {
  kind: 'extra';
  name: string;
  quantity: number;
  unitPrice: number;
};

export type LineInput = HotelLineInput | VehicleLineInput | TripLineInput | ExtraLineInput;

export type QuotationInput = {
  lines: readonly LineInput[];
  discount: number;
  travelStartDate: string | null;
  quotationDate: string;
};

export type PricedLine = {
  kind: LineInput['kind'];
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  unitCost: number | null;
};

export type QuotationPrice = {
  lines: PricedLine[];
  subtotal: number;
  discount: number;
  total: number;
  costTotal: number | null;
  margin: number | null;
};

export type PricingIssue = { field: string; message: string };
export type PricingResult =
  { ok: true; price: QuotationPrice } | { ok: false; issue: PricingIssue };

export const DISCOUNT_TOO_LARGE_MESSAGE = 'The discount cannot be more than the subtotal';
const AT_LEAST_ONE_MESSAGE = 'Use a whole number of 1 or more';
const AT_LEAST_ZERO_MESSAGE = 'Use a whole number of 0 or more';

type LineOutcome = { ok: true; lines: PricedLine[] } | { ok: false; issue: PricingIssue };
type NumberCheck = [field: string, value: number | undefined, min: 0 | 1];

function isWhole(value: number, min: number): boolean {
  return Number.isSafeInteger(value) && value >= min;
}

function covers(rate: PricedRate, day: string): boolean {
  const started = rate.validFrom === null || rate.validFrom <= day;
  const notEnded = rate.validTo === null || rate.validTo >= day;
  return started && notEnded;
}

/** True when `a` should be used instead of `b`: a dated (season) rate first (Q3 A). */
function isPreferred(a: PricedRate, b: PricedRate): boolean {
  const aDated = a.validFrom !== null;
  if (aDated !== (b.validFrom !== null)) return aDated;
  // Saved rates never overlap (M3-03), so this tie rule only keeps the result
  // the same whatever order the rates arrive in.
  return a.price < b.price;
}

/** The rate valid on `day` (both range ends included), or `null`. */
export function pickRate(rates: readonly PricedRate[], day: string): PricedRate | null {
  let chosen: PricedRate | null = null;
  for (const rate of rates) {
    if (!covers(rate, day)) continue;
    if (chosen === null || isPreferred(rate, chosen)) chosen = rate;
  }
  return chosen;
}

function numberChecks(line: LineInput): NumberCheck[] {
  switch (line.kind) {
    case 'hotel':
      return [
        ['rooms', line.rooms, 1],
        ['nights', line.nights, 1],
        ['unitPrice', line.unitPrice, 0],
      ];
    case 'vehicle':
      return [
        ['vehicles', line.vehicles, 1],
        ['days', line.days, 1],
        ['unitPrice', line.unitPrice, 0],
      ];
    case 'trip':
      return [
        ['adults', line.adults, 1],
        ['children', line.children, 0],
        ['unitPrice', line.unitPrice, 0],
        ['childUnitPrice', line.childUnitPrice, 0],
      ];
    case 'extra':
      return [
        ['quantity', line.quantity, 1],
        ['unitPrice', line.unitPrice, 0],
      ];
  }
}

function checkNumbers(line: LineInput, index: number): PricingIssue | null {
  for (const [field, value, min] of numberChecks(line)) {
    if (value === undefined || isWhole(value, min)) continue;
    const message = min === 1 ? AT_LEAST_ONE_MESSAGE : AT_LEAST_ZERO_MESSAGE;
    return { field: `items.${index}.${field}`, message };
  }
  return null;
}

function makeLine(
  kind: LineInput['kind'],
  description: string,
  quantity: number,
  price: { unitPrice: number; unitCost: number | null },
): PricedLine {
  const lineTotal = quantity * price.unitPrice;
  return {
    kind,
    description,
    quantity,
    unitPrice: price.unitPrice,
    lineTotal,
    unitCost: price.unitCost,
  };
}

/** Hotel: rooms x nights; vehicle: vehicles x days, at the rate valid on `day`. */
function priceRatedLine(
  line: HotelLineInput | VehicleLineInput,
  index: number,
  day: string,
): LineOutcome {
  const quantity = line.kind === 'hotel' ? line.rooms * line.nights : line.vehicles * line.days;
  const rate = pickRate(line.rates, day);
  const unitPrice = line.unitPrice ?? rate?.price;
  if (unitPrice === undefined) {
    const message = `No rate for ${line.name} on ${formatDate(day)}`;
    return { ok: false, issue: { field: `items.${index}`, message } };
  }
  const unitCost = rate?.costPrice ?? null;
  return { ok: true, lines: [makeLine(line.kind, line.name, quantity, { unitPrice, unitCost })] };
}

/** Trip: per traveller; a child price splits it into two lines (Q4 A). Trips have no cost yet. */
function priceTripLine(line: TripLineInput): PricedLine[] {
  const unitPrice = line.unitPrice ?? line.departurePrice ?? line.basePrice;
  if (line.childUnitPrice === undefined || line.children === 0) {
    const travellers = line.adults + line.children;
    return [makeLine('trip', line.name, travellers, { unitPrice, unitCost: null })];
  }
  return [
    makeLine('trip', `${line.name} (adults)`, line.adults, { unitPrice, unitCost: null }),
    makeLine('trip', `${line.name} (children)`, line.children, {
      unitPrice: line.childUnitPrice,
      unitCost: null,
    }),
  ];
}

function priceLine(line: LineInput, index: number, day: string): LineOutcome {
  const issue = checkNumbers(line, index);
  if (issue !== null) return { ok: false, issue };
  switch (line.kind) {
    case 'hotel':
    case 'vehicle':
      return priceRatedLine(line, index, day);
    case 'trip':
      return { ok: true, lines: priceTripLine(line) };
    case 'extra': {
      const price = { unitPrice: line.unitPrice, unitCost: null };
      return { ok: true, lines: [makeLine('extra', line.name, line.quantity, price)] };
    }
  }
}

/** Cost of every line, or `null` when any line has no cost (Q2 A). */
function costTotalOf(lines: readonly PricedLine[]): number | null {
  let total = 0;
  for (const line of lines) {
    if (line.unitCost === null) return null;
    total += line.unitCost * line.quantity;
  }
  return total;
}

function summarise(lines: PricedLine[], discount: number): PricingResult {
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  if (!isWhole(discount, 0)) {
    return { ok: false, issue: { field: 'discount', message: AT_LEAST_ZERO_MESSAGE } };
  }
  if (discount > subtotal) {
    return { ok: false, issue: { field: 'discount', message: DISCOUNT_TOO_LARGE_MESSAGE } };
  }
  const total = subtotal - discount;
  const costTotal = costTotalOf(lines);
  const margin = costTotal === null ? null : total - costTotal;
  return { ok: true, price: { lines, subtotal, discount, total, costTotal, margin } };
}

/**
 * Prices a whole quotation. Rates are looked up on the travel start date, or on
 * the quotation date when there is none. The first problem found is returned.
 */
export function priceQuotation(input: QuotationInput): PricingResult {
  const day = input.travelStartDate ?? input.quotationDate;
  const lines: PricedLine[] = [];
  for (const [index, line] of input.lines.entries()) {
    const outcome = priceLine(line, index, day);
    if (!outcome.ok) return outcome;
    lines.push(...outcome.lines);
  }
  return summarise(lines, input.discount);
}
