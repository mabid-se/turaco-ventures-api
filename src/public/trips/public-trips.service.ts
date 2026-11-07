import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  DepartureStatus,
  DestinationRegion,
  Prisma,
  TripCategory,
  TripInclusionKind,
  TripMeal,
  TripType,
} from '../../generated/prisma/client.js';
import { toPakistanDateOnly } from '../../common/listing/public-listing.logic.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE } from './dto/list-public-trips-query.dto.js';
import type { ListPublicTripsQueryDto } from './dto/list-public-trips-query.dto.js';
import type {
  PublicTripDetailDto,
  PublicTripDetailResponseDto,
  PublicTripListResponseDto,
} from './dto/public-trip-response.dto.js';
import {
  buildPaginationMeta,
  calculateSavings,
  calculateStartingPrice,
  pickCoverImageUrl,
  resolveDeparturePrice,
  selectNextDeparture,
  selectPrimaryDestination,
  toDateOnly,
} from './public-trips.logic.js';

interface TripListRow {
  id: string;
  title: string;
  slug: string;
  categories: TripCategory[];
  type: TripType;
  durationDays: number;
  startCity: string;
  scheduleLabel: string | null;
  highlights: string[];
  bestSeason: string | null;
  cardNote: string | null;
  isFeatured: boolean;
  basePrice: number;
  isPricePublic: boolean;
  images: Array<{ url: string; sortOrder: number }>;
  destinations: Array<{
    destination: {
      id: string;
      name: string;
      slug: string;
      region: DestinationRegion;
      sortOrder: number;
      isPublished: boolean;
      deletedAt: Date | null;
    };
  }>;
  departures: Array<{
    startDate: Date;
    status: DepartureStatus;
    priceOverride: number | null;
  }>;
}

interface TripDetailRow extends TripListRow {
  description: string;
  destinations: Array<{
    destination: {
      id: string;
      name: string;
      slug: string;
      region: DestinationRegion;
      summary: string;
      sortOrder: number;
      isPublished: boolean;
      deletedAt: Date | null;
    };
  }>;
  images: Array<{ id: string; url: string; sortOrder: number }>;
  days: Array<{
    id: string;
    dayNumber: number;
    title: string;
    details: string;
    meals: TripMeal[];
    overnightPlace: string | null;
    travelTime: string | null;
  }>;
  inclusions: Array<{ id: string; text: string; kind: TripInclusionKind }>;
  departures: Array<{
    id: string;
    startDate: Date;
    seatsTotal: number;
    seatsTaken: number;
    status: DepartureStatus;
    priceOverride: number | null;
  }>;
}

/** Archived rows are never public, and unpublished rows are invisible. */
const PUBLIC_TRIP_WHERE: Prisma.TripWhereInput = {
  isPublished: true,
  deletedAt: null,
};

function buildListWhere(query: ListPublicTripsQueryDto): Prisma.TripWhereInput {
  const where: Prisma.TripWhereInput = { ...PUBLIC_TRIP_WHERE };

  if (query.category !== undefined) {
    where.categories = { has: query.category };
  }

  if (query.type !== undefined) {
    where.type = query.type;
  }

  if (query.featured !== undefined) {
    where.isFeatured = query.featured;
  }

  const destinationSlug = query.destinationSlug?.trim();
  if (destinationSlug !== undefined && destinationSlug.length > 0) {
    where.destinations = {
      some: {
        destination: { slug: destinationSlug, isPublished: true, deletedAt: null },
      },
    };
  }

  return where;
}

/**
 * Only `scheduled` departures from today onward can be booked by visitors.
 * "Today" is the Pakistan calendar day, so a UTC evening does not skip today.
 */
function futureBookableWhere(today: string): Prisma.DepartureWhereInput {
  return {
    status: 'scheduled',
    deletedAt: null,
    startDate: { gte: new Date(`${today}T00:00:00.000Z`) },
  };
}

@Injectable()
export class PublicTripsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListPublicTripsQueryDto): Promise<PublicTripListResponseDto> {
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = buildListWhere(query);
    const today = toPakistanDateOnly(new Date());

    const [rows, total] = await Promise.all([
      this.prisma.trip.findMany({
        where,
        orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          images: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } },
          destinations: {
            where: { destination: { isPublished: true, deletedAt: null } },
            include: { destination: true },
          },
          departures: {
            where: futureBookableWhere(today),
            select: { startDate: true, status: true, priceOverride: true },
            orderBy: { startDate: 'asc' },
          },
        },
      }),
      this.prisma.trip.count({ where }),
    ]);

    return {
      data: rows.map((row) => this.toListItem(row, today)),
      meta: buildPaginationMeta({ page, pageSize, total }),
    };
  }

  async findBySlug(slug: string): Promise<PublicTripDetailResponseDto> {
    const today = toPakistanDateOnly(new Date());
    const trip = await this.prisma.trip.findFirst({
      where: { ...PUBLIC_TRIP_WHERE, slug },
      include: {
        destinations: {
          where: { destination: { isPublished: true, deletedAt: null } },
          include: { destination: true },
          orderBy: { destination: { name: 'asc' } },
        },
        images: {
          where: { deletedAt: null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
        days: { orderBy: { dayNumber: 'asc' } },
        inclusions: { orderBy: [{ sortOrder: 'asc' }, { text: 'asc' }] },
        departures: { where: futureBookableWhere(today), orderBy: { startDate: 'asc' } },
      },
    });

    if (trip === null) {
      throw new NotFoundException('Trip not found');
    }

    return { data: this.toDetail(trip) };
  }

  private toListItem(trip: TripListRow, today: string): PublicTripListResponseDto['data'][number] {
    const startingPrice = calculateStartingPrice({
      isPricePublic: trip.isPricePublic,
      defaultPrice: trip.basePrice,
      departureOverrides: trip.departures.map((departure) => departure.priceOverride),
    });

    return {
      id: trip.id,
      title: trip.title,
      slug: trip.slug,
      categories: trip.categories,
      type: trip.type,
      durationDays: trip.durationDays,
      startCity: trip.startCity,
      scheduleLabel: trip.scheduleLabel,
      highlights: trip.highlights,
      isFeatured: trip.isFeatured,
      coverImageUrl: pickCoverImageUrl(trip.images),
      defaultPrice: trip.isPricePublic ? trip.basePrice : null,
      startingPrice,
      primaryDestination: selectPrimaryDestination(trip.destinations),
      bestSeason: trip.bestSeason,
      nextDeparture: selectNextDeparture({
        isPricePublic: trip.isPricePublic,
        defaultPrice: trip.basePrice,
        today,
        departures: trip.departures,
      }),
      savings: calculateSavings({
        isPricePublic: trip.isPricePublic,
        defaultPrice: trip.basePrice,
        startingPrice,
      }),
      cardNote: trip.cardNote,
    };
  }

  private toDetail(trip: TripDetailRow): PublicTripDetailDto {
    return {
      id: trip.id,
      title: trip.title,
      slug: trip.slug,
      description: trip.description,
      categories: trip.categories,
      type: trip.type,
      durationDays: trip.durationDays,
      startCity: trip.startCity,
      scheduleLabel: trip.scheduleLabel,
      highlights: trip.highlights,
      bestSeason: trip.bestSeason,
      cardNote: trip.cardNote,
      isFeatured: trip.isFeatured,
      defaultPrice: trip.isPricePublic ? trip.basePrice : null,
      startingPrice: calculateStartingPrice({
        isPricePublic: trip.isPricePublic,
        defaultPrice: trip.basePrice,
        departureOverrides: trip.departures.map((departure) => departure.priceOverride),
      }),
      destinations: trip.destinations.map(({ destination }) => ({
        id: destination.id,
        name: destination.name,
        slug: destination.slug,
        region: destination.region,
        summary: destination.summary,
      })),
      images: trip.images.map((image) => ({
        id: image.id,
        url: image.url,
        sortOrder: image.sortOrder,
      })),
      itineraryDays: trip.days.map((day) => ({
        id: day.id,
        dayNumber: day.dayNumber,
        title: day.title,
        details: day.details,
        meals: day.meals,
        overnightPlace: day.overnightPlace,
        travelTime: day.travelTime,
      })),
      inclusions: trip.inclusions.map((inclusion) => ({
        id: inclusion.id,
        text: inclusion.text,
        kind: inclusion.kind,
      })),
      departures: this.toDepartures(trip),
    };
  }

  private toDepartures(trip: TripDetailRow): PublicTripDetailDto['departures'] {
    return trip.departures.map((departure) => ({
      id: departure.id,
      startDate: toDateOnly(departure.startDate),
      seatsTotal: departure.seatsTotal,
      seatsTaken: departure.seatsTaken,
      status: departure.status,
      departurePrice: resolveDeparturePrice({
        isPricePublic: trip.isPricePublic,
        defaultPrice: trip.basePrice,
        priceOverride: departure.priceOverride,
      }),
    }));
  }
}
