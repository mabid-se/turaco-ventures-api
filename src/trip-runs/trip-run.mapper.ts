import type { Prisma } from '../generated/prisma/client.js';
import type { TripRunDto } from './dto/trip-run-response.dto.js';
import { canBeOnRun } from './trip-run-staff.logic.js';

/** M6-01b: the people on a run now; removed people keep their row with `deletedAt`. */
export const LIVE_STAFF_USER_IDS = {
  where: { deletedAt: null },
  select: { userId: true },
} as const satisfies Prisma.TripRunStaffFindManyArgs;

export const TRIP_RUN_SELECT = {
  id: true,
  number: true,
  title: true,
  startDate: true,
  endDate: true,
  status: true,
  customerName: true,
  peopleCount: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  trip: { select: { id: true, title: true, slug: true } },
  departure: { select: { id: true, startDate: true } },
  quotation: { select: { id: true, number: true } },
  user: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true, image: true } },
  staff: {
    where: { deletedAt: null },
    orderBy: [{ user: { name: 'asc' } }, { userId: 'asc' }],
    select: { user: { select: { id: true, name: true, image: true, role: true, isActive: true } } },
  },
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
    number: row.number,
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
    staff: row.staff.map(({ user }) => ({
      id: user.id,
      name: user.name,
      image: user.image,
      active: canBeOnRun(user),
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
