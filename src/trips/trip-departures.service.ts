import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { toDateOnly, toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateDepartureDto, UpdateDepartureDto } from './dto/departure-input.dto.js';
import type { AdminDepartureDto } from './dto/trip-content-response.dto.js';
import {
  DEPARTURE_NOT_FOUND_MESSAGE,
  planDepartureCreate,
  planDepartureUpdate,
  SAME_DATE_MESSAGE,
} from './trip-content.logic.js';
import { DEPARTURE_SELECT, toDeparture } from './trip-content.mapper.js';
import { lockActiveTrip } from './trip-lock.js';
import { TRIP_NOT_FOUND_MESSAGE, type FieldIssue } from './trips.logic.js';

type Tx = Prisma.TransactionClient;
type Refusal = { ok: false; issues: FieldIssue[] } | { ok: false; message: string };

function refusal(result: Refusal): BadRequestException {
  return 'message' in result
    ? new BadRequestException(result.message)
    : new BadRequestException({ message: 'Validation failed', errors: result.issues });
}

/** `YYYY-MM-DD` as the Date Prisma stores in a `date` column. */
function toDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/**
 * Departures are never deleted (leads point at them). Every write locks the
 * trip first, so the seats and same-date checks see the latest rows (AC-7, AC-9).
 */
@Injectable()
export class TripDeparturesService {
  private readonly logger = new Logger(TripDeparturesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createDeparture(
    tripId: string,
    dto: CreateDepartureDto,
    actor: SessionUser,
  ): Promise<AdminDepartureDto> {
    const today = toPakistanDateOnly(new Date());
    const row = await this.prisma.$transaction(async (tx) => {
      const trip = await lockActiveTrip(tx, tripId);
      if (trip === null) throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
      const planned = planDepartureCreate(dto, { today, tripType: trip.type });
      if (!planned.ok) throw refusal(planned);
      await this.refuseSameDate(tx, tripId, planned.data.startDate);
      return tx.departure.create({
        data: { ...planned.data, tripId, startDate: toDate(planned.data.startDate) },
        select: DEPARTURE_SELECT,
      });
    });
    this.logger.log(`Departure created departureId=${row.id} tripId=${tripId} by=${actor.id}`);
    return toDeparture(row);
  }

  async updateDeparture(
    id: string,
    dto: UpdateDepartureDto,
    actor: SessionUser,
  ): Promise<AdminDepartureDto> {
    const today = toPakistanDateOnly(new Date());
    const result = await this.prisma.$transaction(async (tx) => {
      const current = await this.lockAndRead(tx, id);
      const planned = planDepartureUpdate(
        { ...current, startDate: toDateOnly(current.startDate) },
        { ...dto },
        today,
      );
      if (!planned.ok) throw refusal(planned);
      if (planned.checkSameDate)
        await this.refuseSameDate(tx, current.tripId, planned.startDate, id);
      const { startDate, ...rest } = planned.data;
      const row = await tx.departure.update({
        where: { id },
        data: startDate === undefined ? rest : { ...rest, startDate: toDate(startDate) },
        select: DEPARTURE_SELECT,
      });
      return { row, fields: planned.fields };
    });
    this.logger.log(
      `Departure updated departureId=${id} fields=${result.fields.join(',')} by=${actor.id}`,
    );
    return toDeparture(result.row);
  }

  /** Finds the trip, locks it, then reads the departure again so the seats are fresh. */
  private async lockAndRead(tx: Tx, id: string) {
    const where = { id, deletedAt: null, trip: { deletedAt: null } };
    const found = await tx.departure.findFirst({ where, select: { tripId: true } });
    if (found === null || (await lockActiveTrip(tx, found.tripId)) === null)
      throw new NotFoundException(DEPARTURE_NOT_FOUND_MESSAGE);
    return tx.departure.findFirstOrThrow({
      where,
      select: { tripId: true, startDate: true, seatsTotal: true, seatsTaken: true, status: true },
    });
  }

  /** At most one non-cancelled departure per trip per date (Q3 A). */
  private async refuseSameDate(
    tx: Tx,
    tripId: string,
    startDate: string,
    exceptId?: string,
  ): Promise<void> {
    const taken = await tx.departure.count({
      where: {
        tripId,
        startDate: toDate(startDate),
        deletedAt: null,
        status: { not: 'cancelled' },
        ...(exceptId === undefined ? {} : { id: { not: exceptId } }),
      },
    });
    if (taken > 0) throw new ConflictException(SAME_DATE_MESSAGE);
  }
}
