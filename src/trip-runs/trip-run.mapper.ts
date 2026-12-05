import type { Prisma } from '../generated/prisma/client.js';
import type { TripRunDto } from './dto/trip-run-response.dto.js';

export const TRIP_RUN_SELECT = {
  id: true,
  title: true,
  startDate: true,
  endDate: true,
  status: true,
  customerName: true,
  peopleCount: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  trip: { select: { id: true, title: true } },
  departure: { select: { id: true, startDate: true } },
  quotation: { select: { id: true, number: true } },
  user: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true, image: true } },
} as const satisfies Prisma.TripRunSelect;

type TripRunRow = Prisma.TripRunGetPayload<{ select: typeof TRIP_RUN_SELECT }>;

/** A `@db.Date` value as `YYYY-MM-DD`. */
export function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** A `YYYY-MM-DD` day as the value Prisma saves in a `@db.Date` column. */
export function fromDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** M6-01: the response shape; a link that is not set is `null`. */
export function toTripRun(row: TripRunRow): TripRunDto {
  const { departure } = row;
  return {
    id: row.id,
    title: row.title,
    startDate: toDateOnly(row.startDate),
    endDate: toDateOnly(row.endDate),
    status: row.status,
    customerName: row.customerName,
    peopleCount: row.peopleCount,
    notes: row.notes,
    trip: row.trip,
    departure:
      departure === null ? null : { id: departure.id, startDate: toDateOnly(departure.startDate) },
    quotation: row.quotation,
    customer: row.user,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
