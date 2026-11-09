import { Injectable, NotFoundException } from '@nestjs/common';
import { toPakistanDateOnly } from '../../common/listing/public-listing.logic.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ListPublicTripsQueryDto } from './dto/list-public-trips-query.dto.js';
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE } from './dto/list-public-trips-query.dto.js';
import type {
  PublicTripDetailResponseDto,
  PublicTripListResponseDto,
} from './dto/public-trip-response.dto.js';
import {
  buildPaginationMeta,
  expandTripTypeFilter,
  sortTripsForNextDeparture,
} from './public-trips.logic.js';
import type { TripListRow } from './public-trips.mapper.js';
import { toTripDetail, toTripListItem } from './public-trips.mapper.js';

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
    const types = expandTripTypeFilter(query.type);
    if (types !== undefined) {
      where.type = { in: types };
    }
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

    const include = {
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
    } satisfies Prisma.TripInclude;

    let rows: TripListRow[];
    let total: number;

    if (query.sort === 'next_departure') {
      // The next departure lives on a related row, so the order is decided in
      // memory and the page is sliced after sorting. The public catalogue is
      // small; this keeps the rule in one tested pure function.
      const all = await this.prisma.trip.findMany({
        where,
        orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
        include,
      });
      const sorted = sortTripsForNextDeparture(all, today);
      rows = sorted.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);
      total = all.length;
    } else {
      const [found, count] = await Promise.all([
        this.prisma.trip.findMany({
          where,
          orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          include,
        }),
        this.prisma.trip.count({ where }),
      ]);
      rows = found;
      total = count;
    }

    return {
      data: rows.map((row) => toTripListItem(row, today)),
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
        days: {
          orderBy: { dayNumber: 'asc' },
          include: {
            stops: { orderBy: [{ sortOrder: 'asc' }, { time: 'asc' }] },
          },
        },
        inclusions: { orderBy: [{ sortOrder: 'asc' }, { text: 'asc' }] },
        departures: { where: futureBookableWhere(today), orderBy: { startDate: 'asc' } },
      },
    });

    if (trip === null) {
      throw new NotFoundException('Trip not found');
    }

    return { data: toTripDetail(trip) };
  }
}
