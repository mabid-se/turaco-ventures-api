import type { Prisma } from '../generated/prisma/client.js';
import type { LineInput, PricedRate } from './pricing.js';
import type { QuotationIssue } from './quotations.logic.js';

/**
 * Turns the staff's line choices into the inputs `pricing.ts` needs: it loads
 * the room types, vehicles, trips and departures with their live rates, and
 * refuses archived, unknown or mismatched ones (AC-10). Database reads only.
 */

type Client = Prisma.TransactionClient;

/** One sent line, the shape of `QuotationItemInputDto` (also rebuilt from saved rows). */
export type LineChoice =
  | { kind: 'hotel'; roomTypeId: string; rooms: number; nights: number; unitPrice?: number }
  | { kind: 'vehicle'; vehicleId: string; vehicles: number; days: number; unitPrice?: number }
  | {
      kind: 'trip';
      tripId: string;
      departureId?: string;
      adults: number;
      children: number;
      unitPrice?: number;
      childUnitPrice?: number;
    }
  | { kind: 'extra'; description: string; quantity: number; unitPrice: number };

export type ResolvedLines =
  { ok: true; lines: LineInput[] } | { ok: false; issues: QuotationIssue[] };

type RateRow = {
  validFrom: Date | null;
  validTo: Date | null;
  costPrice: number | null;
  price: number;
};

const LIVE = { where: { deletedAt: null } } as const;

function day(value: Date | null): string | null {
  return value === null ? null : value.toISOString().slice(0, 10);
}

function toRates(rows: RateRow[]): PricedRate[] {
  return rows.map((row) => ({
    validFrom: day(row.validFrom),
    validTo: day(row.validTo),
    price: row.price,
    costPrice: row.costPrice,
  }));
}

function idsOf<K extends LineChoice['kind']>(
  choices: readonly LineChoice[],
  kind: K,
  pick: (choice: Extract<LineChoice, { kind: K }>) => string | undefined,
): string[] {
  const ids = choices
    .filter((choice): choice is Extract<LineChoice, { kind: K }> => choice.kind === kind)
    .map(pick)
    .filter((id): id is string => id !== undefined);
  return [...new Set(ids)];
}

async function loadSources(client: Client, choices: readonly LineChoice[]) {
  const [roomTypes, vehicles, trips, departures] = await Promise.all([
    client.hotelRoomType.findMany({
      where: { id: { in: idsOf(choices, 'hotel', (c) => c.roomTypeId) }, deletedAt: null },
      select: {
        id: true,
        name: true,
        hotel: { select: { name: true, deletedAt: true } },
        rates: {
          ...LIVE,
          select: { validFrom: true, validTo: true, costPrice: true, pricePerNight: true },
        },
      },
    }),
    client.vehicle.findMany({
      where: { id: { in: idsOf(choices, 'vehicle', (c) => c.vehicleId) }, deletedAt: null },
      select: {
        id: true,
        name: true,
        rates: {
          ...LIVE,
          select: { validFrom: true, validTo: true, costPrice: true, pricePerDay: true },
        },
      },
    }),
    client.trip.findMany({
      where: { id: { in: idsOf(choices, 'trip', (c) => c.tripId) }, deletedAt: null },
      select: { id: true, title: true, basePrice: true },
    }),
    client.departure.findMany({
      where: { id: { in: idsOf(choices, 'trip', (c) => c.departureId) }, deletedAt: null },
      select: { id: true, tripId: true, priceOverride: true },
    }),
  ]);
  return {
    roomTypes: new Map(
      roomTypes.filter((row) => row.hotel.deletedAt === null).map((row) => [row.id, row]),
    ),
    vehicles: new Map(vehicles.map((row) => [row.id, row])),
    trips: new Map(trips.map((row) => [row.id, row])),
    departures: new Map(departures.map((row) => [row.id, row])),
  };
}

type Sources = Awaited<ReturnType<typeof loadSources>>;
type Outcome = { line: LineInput } | { issue: QuotationIssue };

function refused(index: number, field: string, thing: string): Outcome {
  return { issue: { field: `items.${index}.${field}`, message: `Choose an active ${thing}` } };
}

function resolveTrip(
  choice: Extract<LineChoice, { kind: 'trip' }>,
  index: number,
  sources: Sources,
): Outcome {
  const trip = sources.trips.get(choice.tripId);
  if (trip === undefined) return refused(index, 'tripId', 'trip');
  const departure =
    choice.departureId === undefined ? null : sources.departures.get(choice.departureId);
  if (departure === undefined || (departure !== null && departure.tripId !== trip.id)) {
    return refused(index, 'departureId', 'departure');
  }
  return {
    line: {
      kind: 'trip',
      name: trip.title,
      adults: choice.adults,
      children: choice.children,
      basePrice: trip.basePrice,
      departurePrice: departure?.priceOverride ?? null,
      unitPrice: choice.unitPrice,
      childUnitPrice: choice.childUnitPrice,
    },
  };
}

function resolveOne(choice: LineChoice, index: number, sources: Sources): Outcome {
  switch (choice.kind) {
    case 'hotel': {
      const roomType = sources.roomTypes.get(choice.roomTypeId);
      if (roomType === undefined) return refused(index, 'roomTypeId', 'room type');
      const rates = roomType.rates.map((rate) => ({ ...rate, price: rate.pricePerNight }));
      const name = `${roomType.hotel.name} - ${roomType.name}`;
      const { rooms, nights, unitPrice } = choice;
      return { line: { kind: 'hotel', name, rooms, nights, unitPrice, rates: toRates(rates) } };
    }
    case 'vehicle': {
      const vehicle = sources.vehicles.get(choice.vehicleId);
      if (vehicle === undefined) return refused(index, 'vehicleId', 'vehicle');
      const rates = vehicle.rates.map((rate) => ({ ...rate, price: rate.pricePerDay }));
      const { vehicles, days, unitPrice } = choice;
      const line = { kind: 'vehicle' as const, name: vehicle.name, vehicles, days, unitPrice };
      return { line: { ...line, rates: toRates(rates) } };
    }
    case 'trip':
      return resolveTrip(choice, index, sources);
    case 'extra': {
      const { description, quantity, unitPrice } = choice;
      return { line: { kind: 'extra', name: description, quantity, unitPrice } };
    }
  }
}

/** Every refused line is reported at once, so the builder can mark them all. */
export async function resolveLines(
  client: Client,
  choices: readonly LineChoice[],
): Promise<ResolvedLines> {
  const sources = await loadSources(client, choices);
  const lines: LineInput[] = [];
  const issues: QuotationIssue[] = [];
  for (const [index, choice] of choices.entries()) {
    const outcome = resolveOne(choice, index, sources);
    if ('issue' in outcome) issues.push(outcome.issue);
    else lines.push(outcome.line);
  }
  return issues.length > 0 ? { ok: false, issues } : { ok: true, lines };
}
