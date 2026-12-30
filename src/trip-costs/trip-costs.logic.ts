/**
 * The trip cost calculation (M9-01), as in the owner's Excel sheet. Pure: no
 * Nest, no Prisma, no I/O. Preview and saved versions both use it, and results
 * are never stored, so they always agree with the lines.
 */

export const TRIP_COST_NOT_FOUND_MESSAGE = 'Cost version not found';
export const REPEATED_COST_CITY_MESSAGE = 'List each city once';
export const NO_SELLING_PRICE_MESSAGE = 'Type a selling price first';
export const NOT_THIS_VERSION_MESSAGE = 'Choose a city of this version';

export const MAX_NAME_LENGTH = 100;
const COPY_SUFFIX = ' (copy)';

export const COST_LINE_TYPES = [
  'per_day',
  'fuel',
  'fixed',
  'per_person_day',
  'per_person_night',
  'per_unit',
  'per_person',
] as const;
export type CostLineType = (typeof COST_LINE_TYPES)[number];

const PERSON_TYPES: readonly CostLineType[] = ['per_person_day', 'per_person_night', 'per_person'];

/** One line; the fields its type does not use are `null`. */
export type CostLine = {
  type: CostLineType;
  label: string;
  price: number | null;
  km: number | null;
  nights: number | null;
  quantity: number | null;
  payingGuestsOnly: boolean;
};

/** A line as it is sent: the DTO requires the fields of its type. */
export type SentCostLine = Pick<CostLine, 'type' | 'label'> & Partial<CostLine>;

export type CostCity = {
  city: string;
  extraKm: number;
  extraAmount: number;
  sellingPrice: number | null;
};

export type CostBasis = {
  days: number;
  payingGuests: number;
  staff: number;
  vehicles: number;
  kmPerLitre: number;
  petrolPrice: number;
};

export type CostInput = CostBasis & { lines: readonly CostLine[]; cities: readonly CostCity[] };

export type CityResult = {
  extraCost: number;
  totalCost: number;
  costPerPerson: number;
  profitPerPerson: number | null;
};

export type CostResult = {
  /** Paying guests plus staff. */
  people: number;
  totalCost: number;
  costPerPerson: number;
  /** In the order of the lines. */
  lineTotals: number[];
  /** In the order of the cities. */
  cities: CityResult[];
  warnings: string[];
};

/** Whole rupees: the only place where a cost can have a part of a rupee. */
function fuelCost(km: number, basis: CostBasis): number {
  return Math.round((km * basis.petrolPrice * basis.vehicles) / basis.kmPerLitre);
}

type Quantities = Pick<CostLine, 'nights' | 'quantity'> & { people: number };

/** What the price of a line is multiplied by, for every type but `fuel`. */
const TIMES: Record<
  Exclude<CostLineType, 'fuel'>,
  (line: Quantities, basis: CostBasis) => number
> = {
  per_day: (_line, basis) => basis.vehicles * basis.days,
  fixed: () => 1,
  per_person_day: (line, basis) => line.people * basis.days,
  per_person_night: (line) => line.people * (line.nights ?? 0),
  per_unit: (line) => line.quantity ?? 0,
  per_person: (line) => line.people,
};

function lineTotal(line: CostLine, basis: CostBasis): number {
  if (line.type === 'fuel') return fuelCost(line.km ?? 0, basis);
  const people = basis.payingGuests + (line.payingGuestsOnly ? 0 : basis.staff);
  return (line.price ?? 0) * TIMES[line.type]({ ...line, people }, basis);
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Profit is taken from the rounded cost, so the figures on the screen add up. */
function cityResult(city: CostCity, tripTotal: number, basis: CostBasis): CityResult {
  const extraCost = fuelCost(city.extraKm, basis) + city.extraAmount;
  const totalCost = tripTotal + extraCost;
  const costPerPerson = Math.round(totalCost / basis.payingGuests);
  const profitPerPerson = city.sellingPrice === null ? null : city.sellingPrice - costPerPerson;
  return { extraCost, totalCost, costPerPerson, profitPerPerson };
}

/** AC-6: a version with warnings can still be saved. */
function findWarnings(input: CostInput, tripDays: number): string[] {
  const { days, lines } = input;
  const warnings: string[] = [];
  const nights = sum(
    lines.filter((line) => line.type === 'per_person_night').map((line) => line.nights ?? 0),
  );
  if (nights !== days - 1) {
    warnings.push(`Hotel nights add up to ${nights}; a ${days}-day trip has ${days - 1}`);
  }
  if (days !== tripDays) {
    const own = days === 1 ? '1 day' : `${days} days`;
    warnings.push(`This version is for ${own}; the trip has ${tripDays}`);
  }
  return warnings;
}

export function workOutCost(input: CostInput, tripDays: number): CostResult {
  const lineTotals = input.lines.map((line) => lineTotal(line, input));
  const totalCost = sum(lineTotals);
  return {
    people: input.payingGuests + input.staff,
    totalCost,
    costPerPerson: Math.round(totalCost / input.payingGuests),
    lineTotals,
    cities: input.cities.map((city) => cityResult(city, totalCost, input)),
    warnings: findWarnings(input, tripDays),
  };
}

/** Empties the fields the line's type does not use, so none is saved unseen. */
export function cleanLine(line: SentCostLine): CostLine {
  const { type, label } = line;
  return {
    type,
    label,
    price: type === 'fuel' ? null : (line.price ?? null),
    km: type === 'fuel' ? (line.km ?? null) : null,
    nights: type === 'per_person_night' ? (line.nights ?? null) : null,
    quantity: type === 'per_unit' ? (line.quantity ?? null) : null,
    payingGuestsOnly: PERSON_TYPES.includes(type) && line.payingGuestsOnly === true,
  };
}

export function repeatedCityIssues(
  cities: ReadonlyArray<{ city: string }>,
): Array<{ field: string; message: string }> {
  const names = cities.map(({ city }) => city.trim().toLowerCase());
  return names.flatMap((name, index) =>
    names.indexOf(name) === index
      ? []
      : [{ field: `cities.${index}.city`, message: REPEATED_COST_CITY_MESSAGE }],
  );
}

export function averagePrice(prices: readonly number[]): number | null {
  return prices.length === 0 ? null : Math.round(sum(prices) / prices.length);
}

export function copyName(name: string): string {
  return `${name.slice(0, MAX_NAME_LENGTH - COPY_SUFFIX.length)}${COPY_SUFFIX}`;
}
