import { Injectable } from '@nestjs/common';
import { toPakistanDateOnly } from '../../common/listing/public-listing.logic.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ListPublicHotelsQueryDto } from './dto/list-public-hotels-query.dto.js';
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE } from './dto/list-public-hotels-query.dto.js';
import type { PublicHotelListResponseDto } from './dto/public-hotel-response.dto.js';
import { toPublicHotelCard } from './public-hotels.logic.js';

interface HotelRateRow {
  pricePerNight: number;
  validFrom: Date | null;
  validTo: Date | null;
}

interface HotelCardRow {
  id: string;
  name: string;
  address: string;
  starRating: number | null;
  amenities: string[];
  isPricePublic: boolean;
  destination: { id: string; name: string; slug: string };
  images: Array<{ id: string; url: string; sortOrder: number; caption: string | null }>;
  roomTypes: Array<{
    id: string;
    name: string;
    capacity: number;
    rates: HotelRateRow[];
  }>;
}

/**
 * A hotel is public only when it is published and not archived, and only while
 * its destination is public too. Archived rows are never returned.
 */
function buildListWhere(query: ListPublicHotelsQueryDto): Prisma.HotelWhereInput {
  const destination: Prisma.DestinationWhereInput = { isPublished: true, deletedAt: null };

  const destinationSlug = query.destinationSlug?.trim();
  if (destinationSlug !== undefined && destinationSlug.length > 0) {
    destination.slug = destinationSlug;
  }

  return { isPublished: true, deletedAt: null, destination };
}

@Injectable()
export class PublicHotelsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListPublicHotelsQueryDto): Promise<PublicHotelListResponseDto> {
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = buildListWhere(query);

    const [rows, total] = await Promise.all([
      this.prisma.hotel.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          destination: { select: { id: true, name: true, slug: true } },
          images: {
            where: { deletedAt: null },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          },
          roomTypes: {
            where: { deletedAt: null },
            select: {
              id: true,
              name: true,
              capacity: true,
              rates: {
                where: { deletedAt: null },
                select: { pricePerNight: true, validFrom: true, validTo: true },
              },
            },
          },
        },
      }),
      this.prisma.hotel.count({ where }),
    ]);

    const today = toPakistanDateOnly(new Date());

    return {
      data: rows.map((row) => toPublicHotelCard(row as HotelCardRow, today)),
      meta: { page, pageSize, total },
    };
  }
}
