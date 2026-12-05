import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { QUOTATION_NOT_FOUND_MESSAGE } from '../quotations/quotations.logic.js';
import { toDateOnly } from './trip-run.mapper.js';
import {
  DEPARTURE_CANCELLED_MESSAGE,
  DEPARTURE_HAS_RUN_MESSAGE,
  DEPARTURE_NOT_FOUND_MESSAGE,
  NO_SOURCE,
  QUOTATION_HAS_RUN_MESSAGE,
  QUOTATION_NOT_ACCEPTED_MESSAGE,
  departureDefaults,
  quotationDefaults,
  type SourceDefaults,
  type TripShape,
} from './trip-runs.logic.js';

/** The links a new run keeps, plus what its source fills in. */
export interface TripRunSource {
  defaults: SourceDefaults;
  links: {
    tripId: string | null;
    departureId: string | null;
    quotationId: string | null;
    userId: string | null;
  };
}

const TRIP_SHAPE_SELECT = {
  id: true,
  title: true,
  durationDays: true,
  days: { select: { dayNumber: true }, orderBy: { dayNumber: 'asc' } },
} as const satisfies Prisma.TripSelect;

function toShape(trip: {
  title: string;
  durationDays: number;
  days: Array<{ dayNumber: number }>;
}): TripShape {
  return {
    title: trip.title,
    durationDays: trip.durationDays,
    dayNumbers: trip.days.map((day) => day.dayNumber),
  };
}

const NO_LINKS: TripRunSource['links'] = {
  tripId: null,
  departureId: null,
  quotationId: null,
  userId: null,
};

const QUOTATION_SOURCE_SELECT = {
  number: true,
  status: true,
  travelStartDate: true,
  userId: true,
  lead: { select: { name: true, adults: true, children: true } },
  items: {
    where: { kind: 'trip', tripId: { not: null } },
    orderBy: { position: 'asc' },
    take: 1,
    select: { adults: true, children: true, trip: { select: TRIP_SHAPE_SELECT } },
  },
  tripRuns: { where: { deletedAt: null }, select: { id: true }, take: 1 },
} as const satisfies Prisma.QuotationSelect;

type QuotationSourceRow = Prisma.QuotationGetPayload<{ select: typeof QUOTATION_SOURCE_SELECT }>;

/** The `404` or `409` for a quotation that cannot start a run. */
function assertQuotationUsable(quotation: QuotationSourceRow | null): QuotationSourceRow {
  if (quotation === null) {
    throw new NotFoundException(QUOTATION_NOT_FOUND_MESSAGE);
  }
  if (quotation.status !== 'accepted') {
    throw new ConflictException(QUOTATION_NOT_ACCEPTED_MESSAGE);
  }
  if (quotation.tripRuns.length > 0) {
    throw new ConflictException(QUOTATION_HAS_RUN_MESSAGE);
  }
  return quotation;
}

/** The first trip line with its trip and people, or `null` for a quotation without one. */
function firstTripLine(quotation: QuotationSourceRow) {
  const line = quotation.items[0];
  if (line === undefined || line.trip === null) {
    return null;
  }
  return {
    tripId: line.trip.id,
    trip: toShape(line.trip),
    people: (line.adults ?? 0) + (line.children ?? 0),
  };
}

/** AC-2 and AC-5 (Q2 A): an accepted quotation with no active run. */
async function fromQuotation(prisma: PrismaService, quotationId: string): Promise<TripRunSource> {
  const quotation = assertQuotationUsable(
    await prisma.quotation.findFirst({
      where: { id: quotationId, deletedAt: null },
      select: QUOTATION_SOURCE_SELECT,
    }),
  );
  const line = firstTripLine(quotation);
  const start = quotation.travelStartDate;
  const defaults = quotationDefaults({
    number: quotation.number,
    travelStartDate: start === null ? null : toDateOnly(start),
    leadName: quotation.lead.name,
    leadPeople: quotation.lead.adults + quotation.lead.children,
    tripLine: line,
  });
  return {
    defaults,
    links: { ...NO_LINKS, tripId: line?.tripId ?? null, quotationId, userId: quotation.userId },
  };
}

/** AC-3 and AC-5 (Q3 A): a scheduled departure with no active run. */
async function fromDeparture(prisma: PrismaService, departureId: string): Promise<TripRunSource> {
  const departure = await prisma.departure.findFirst({
    where: { id: departureId, deletedAt: null },
    select: {
      startDate: true,
      seatsTaken: true,
      status: true,
      trip: { select: TRIP_SHAPE_SELECT },
      tripRuns: { where: { deletedAt: null }, select: { id: true }, take: 1 },
    },
  });
  if (departure === null) {
    throw new NotFoundException(DEPARTURE_NOT_FOUND_MESSAGE);
  }
  if (departure.status === 'cancelled') {
    throw new ConflictException(DEPARTURE_CANCELLED_MESSAGE);
  }
  if (departure.tripRuns.length > 0) {
    throw new ConflictException(DEPARTURE_HAS_RUN_MESSAGE);
  }
  return {
    defaults: departureDefaults({
      startDate: toDateOnly(departure.startDate),
      seatsTaken: departure.seatsTaken,
      trip: toShape(departure.trip),
    }),
    links: { ...NO_LINKS, tripId: departure.trip.id, departureId },
  };
}

/** What the create body points at; the DTO check makes sure it is at most one. */
export function loadTripRunSource(
  prisma: PrismaService,
  ids: { quotationId?: string; departureId?: string },
): Promise<TripRunSource> {
  if (ids.quotationId !== undefined) {
    return fromQuotation(prisma, ids.quotationId);
  }
  if (ids.departureId !== undefined) {
    return fromDeparture(prisma, ids.departureId);
  }
  return Promise.resolve({ defaults: NO_SOURCE, links: NO_LINKS });
}
