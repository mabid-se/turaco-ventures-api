import { Injectable } from '@nestjs/common';
import { resolvePage, type PageQueryDto } from '../common/http/page-query.dto.js';
import { pickCoverImageUrl, toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ItineraryDto, ItineraryListDto } from './dto/itinerary.dto.js';
import { itineraryDates, sortItineraries } from './itinerary-dates.logic.js';

const TRIP_SELECT = {
  slug: true,
  title: true,
  durationDays: true,
  images: { where: { deletedAt: null }, select: { url: true, sortOrder: true } },
  days: {
    orderBy: { dayNumber: 'asc' },
    select: {
      dayNumber: true,
      title: true,
      details: true,
      meals: true,
      overnightPlace: true,
      travelTime: true,
      stops: {
        orderBy: [{ sortOrder: 'asc' }, { time: 'asc' }],
        select: { time: true, label: true },
      },
    },
  },
} as const satisfies Prisma.TripSelect;

type TripRow = Prisma.TripGetPayload<{ select: typeof TRIP_SELECT }>;
type Line = { adults: number | null; children: number | null; trip: TripRow };

function toItinerary(
  quotation: { id: string; number: string; travelStartDate: Date | null },
  line: Line,
): ItineraryDto {
  const start =
    quotation.travelStartDate === null
      ? null
      : quotation.travelStartDate.toISOString().slice(0, 10);
  const { trip } = line;
  const dates = itineraryDates(
    start,
    trip.durationDays,
    trip.days.map((day) => day.dayNumber),
  );
  return {
    quotationId: quotation.id,
    quotationNumber: quotation.number,
    trip: { slug: trip.slug, title: trip.title, coverImageUrl: pickCoverImageUrl(trip.images) },
    startDate: dates.startDate,
    endDate: dates.endDate,
    people: (line.adults ?? 0) + (line.children ?? 0),
    days: trip.days.map((day, index) => ({ ...day, date: dates.dayDates[index] ?? null })),
  };
}

/**
 * M5-02 (Q1 A): a booked trip is a trip line on one of the customer's accepted
 * quotations; M6 switches this to trip runs. Days are the trip's own, as they
 * are now. Filtered by the session user's id.
 */
@Injectable()
export class MeItinerariesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(customerId: string, query: PageQueryDto): Promise<ItineraryListDto> {
    const { page, pageSize, skip, take } = resolvePage(query);
    const quotations = await this.prisma.quotation.findMany({
      where: { userId: customerId, deletedAt: null, status: 'accepted' },
      select: {
        id: true,
        number: true,
        travelStartDate: true,
        items: {
          where: { kind: 'trip', tripId: { not: null } },
          orderBy: { position: 'asc' },
          select: { adults: true, children: true, trip: { select: TRIP_SELECT } },
        },
      },
    });
    const all = quotations.flatMap((quotation) =>
      quotation.items
        .filter((line): line is Line => line.trip !== null)
        .map((line) => toItinerary(quotation, line)),
    );
    const sorted = sortItineraries(all, toPakistanDateOnly(new Date()));
    return {
      data: sorted.slice(skip, skip + take),
      meta: { page, pageSize, total: sorted.length },
    };
  }
}
