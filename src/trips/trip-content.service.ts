import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ReplaceTripDaysDto } from './dto/replace-trip-days.dto.js';
import type { ReplaceTripInclusionsDto } from './dto/replace-trip-inclusions.dto.js';
import type {
  TripDayListResponseDto,
  TripInclusionListResponseDto,
} from './dto/trip-content-response.dto.js';
import {
  buildInclusions,
  buildItinerary,
  startsAtDayZero,
  type ItineraryDay,
} from './trip-content.logic.js';
import {
  DAY_ORDER,
  DAY_SELECT,
  INCLUSION_ORDER,
  INCLUSION_SELECT,
  toTripDay,
  toTripInclusion,
} from './trip-content.mapper.js';
import { lockActiveTrip, type LockedTrip } from './trip-lock.js';
import { TRIP_NOT_FOUND_MESSAGE, type FieldIssue } from './trips.logic.js';

type Tx = Prisma.TransactionClient;

function validationError(issues: FieldIssue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: issues });
}

async function lockOrNotFound(tx: Tx, tripId: string): Promise<LockedTrip> {
  const trip = await lockActiveTrip(tx, tripId);
  if (trip === null) throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
  return trip;
}

/** Days, stops and inclusions have no archive column: a replace deletes and rewrites them. */
@Injectable()
export class TripContentService {
  private readonly logger = new Logger(TripContentService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Replaces the itinerary in one transaction: a refused list keeps the old one (AC-2, AC-3). */
  async replaceDays(
    tripId: string,
    dto: ReplaceTripDaysDto,
    actor: SessionUser,
  ): Promise<TripDayListResponseDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      const trip = await lockOrNotFound(tx, tripId);
      const built = buildItinerary(dto.days, trip.durationDays, dto.startsNightBefore === true);
      if (!built.ok) throw validationError(built.issues);
      await tx.tripDay.deleteMany({ where: { tripId } });
      await this.insertDays(tx, tripId, built.days);
      await tx.trip.update({ where: { id: tripId }, data: { updatedAt: new Date() } });
      const rows = await tx.tripDay.findMany({
        where: { tripId },
        select: DAY_SELECT,
        orderBy: [...DAY_ORDER],
      });
      return { rows, stopCount: built.stopCount };
    });
    this.logger.log(
      `Trip days replaced tripId=${tripId} days=${String(result.rows.length)} stops=${String(result.stopCount)} by=${actor.id}`,
    );
    return {
      data: result.rows.map(toTripDay),
      startsNightBefore: startsAtDayZero(result.rows.map((row) => row.dayNumber)),
    };
  }

  /** Replaces every included and excluded line in one transaction (AC-5). */
  async replaceInclusions(
    tripId: string,
    dto: ReplaceTripInclusionsDto,
    actor: SessionUser,
  ): Promise<TripInclusionListResponseDto> {
    const built = buildInclusions(dto.inclusions);
    if (!built.ok) throw validationError(built.issues);
    const rows = await this.prisma.$transaction(async (tx) => {
      await lockOrNotFound(tx, tripId);
      await tx.tripInclusion.deleteMany({ where: { tripId } });
      if (built.rows.length > 0)
        await tx.tripInclusion.createMany({ data: built.rows.map((row) => ({ ...row, tripId })) });
      await tx.trip.update({ where: { id: tripId }, data: { updatedAt: new Date() } });
      return tx.tripInclusion.findMany({
        where: { tripId },
        select: INCLUSION_SELECT,
        orderBy: [...INCLUSION_ORDER],
      });
    });
    const included = rows.filter((row) => row.kind === 'included').length;
    this.logger.log(
      `Trip inclusions replaced tripId=${tripId} included=${String(included)} excluded=${String(rows.length - included)} by=${actor.id}`,
    );
    return { data: rows.map(toTripInclusion) };
  }

  /** Two inserts in all: the days, then every stop linked by its day number. */
  private async insertDays(tx: Tx, tripId: string, days: ItineraryDay[]): Promise<void> {
    if (days.length === 0) return;
    const saved = await tx.tripDay.createManyAndReturn({
      data: days.map(({ stops: _stops, ...day }) => ({ ...day, tripId })),
      select: { id: true, dayNumber: true },
    });
    const dayIds = new Map(saved.map((row) => [row.dayNumber, row.id]));
    const stops = days.flatMap((day) =>
      day.stops.map((stop) => ({ ...stop, tripDayId: dayIds.get(day.dayNumber) ?? '' })),
    );
    if (stops.length > 0) await tx.tripDayStop.createMany({ data: stops });
  }
}
