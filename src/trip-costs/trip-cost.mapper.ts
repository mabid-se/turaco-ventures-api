import type { Prisma } from '../generated/prisma/client.js';
import type {
  CreateTripCostDto,
  TripCostCityInputDto,
  TripCostLineInputDto,
} from './dto/trip-cost-input.dto.js';
import type {
  CompanyPriceDto,
  CompanyPriceListDto,
  TripCostDto,
  TripCostPreviewDto,
} from './dto/trip-cost-response.dto.js';
import {
  averagePrice,
  cleanLine,
  workOutCost,
  type CostBasis,
  type CostCity,
  type CostInput,
} from './trip-costs.logic.js';

const IN_ORDER = { orderBy: { position: 'asc' } } as const;

const LINE_SELECT = {
  type: true,
  label: true,
  price: true,
  km: true,
  nights: true,
  quantity: true,
  payingGuestsOnly: true,
} as const satisfies Prisma.TripCostLineSelect;

const CITY_SELECT = {
  id: true,
  city: true,
  extraKm: true,
  extraAmount: true,
  sellingPrice: true,
} as const satisfies Prisma.TripCostCitySelect;

export const COST_SELECT = {
  id: true,
  tripId: true,
  name: true,
  days: true,
  payingGuests: true,
  staff: true,
  vehicles: true,
  kmPerLitre: true,
  petrolPrice: true,
  usedPrice: true,
  usedPriceAt: true,
  createdAt: true,
  updatedAt: true,
  trip: { select: { durationDays: true, slug: true } },
  lines: { ...IN_ORDER, select: LINE_SELECT },
  cities: { ...IN_ORDER, select: CITY_SELECT },
} as const satisfies Prisma.TripCostSelect;

export type CostRow = Prisma.TripCostGetPayload<{ select: typeof COST_SELECT }>;

export const COMPANY_PRICES_ARGS = {
  ...IN_ORDER,
  select: { name: true, price: true, city: true, note: true },
} as const;

type Basis = Pick<CreateTripCostDto, 'name' | keyof CostBasis>;

/** The version's own columns; a field that was not sent stays `undefined`. */
export function basisColumns(source: Basis): Basis;
export function basisColumns(source: Partial<Basis>): Partial<Basis>;
export function basisColumns(source: Partial<Basis>): Partial<Basis> {
  const { name, days, payingGuests, staff, vehicles, kmPerLitre, petrolPrice } = source;
  return { name, days, payingGuests, staff, vehicles, kmPerLitre, petrolPrice };
}

export function toLineRows(lines: readonly TripCostLineInputDto[]) {
  return lines.map((line, position) => ({ ...cleanLine(line), position }));
}

/** Named fields only, so the id of a copied city is never reused. */
export function toCityRows(cities: ReadonlyArray<TripCostCityInputDto | CostCity>) {
  return cities.map(({ city, extraKm, extraAmount, sellingPrice }, position) => ({
    city,
    extraKm,
    extraAmount,
    sellingPrice: sellingPrice ?? null,
    position,
  }));
}

/** The inputs beside their results; a saved city keeps its id. */
function withResults<City extends CostCity>(
  input: Omit<CostInput, 'cities'> & { cities: readonly City[] },
  tripDays: number,
) {
  const { people, totalCost, costPerPerson, lineTotals, cities, warnings } = workOutCost(
    input,
    tripDays,
  );
  return {
    people,
    totalCost,
    costPerPerson,
    warnings,
    lines: input.lines.map((line, index) => ({ ...line, total: lineTotals[index] })),
    cities: input.cities.map((city, index) => ({ ...city, ...cities[index] })),
  };
}

export function toPreview(input: CostInput, tripDays: number): TripCostPreviewDto {
  return withResults(input, tripDays);
}

export function toTripCost(row: CostRow): TripCostDto {
  const { trip, usedPriceAt, createdAt, updatedAt, ...version } = row;
  return {
    ...version,
    tripSlug: trip.slug,
    ...withResults(version, trip.durationDays),
    usedPriceAt: usedPriceAt?.toISOString() ?? null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export function toCompanyPrices(data: CompanyPriceDto[]): CompanyPriceListDto {
  return { data, average: averagePrice(data.map(({ price }) => price)) };
}
