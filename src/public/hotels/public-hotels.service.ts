import { Injectable } from '@nestjs/common';
import {
  pickCoverImageUrl,
  pickStartingPrice,
  toDateOnly,
  toPakistanDateOnly,
} from '../../common/listing/public-listing.logic.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE } from './dto/list-public-hotels-query.dto.js';
import type { ListPublicHotelsQueryDto } from './dto/list-public-hotels-query.dto.js';
import type {
  PublicHotelListItemDto,
  PublicHotelListResponseDto,
} from './dto/public-hotel-response.dto.js';

interface HotelRateRow {
  pricePerNight: number;
  validFrom: Date | null;
  validTo: Date | null;
}

interface HotelListRow {
  id: string;
  name: string;
  address: string;
  starRating: number | null;
  amenities: string[];
  isPricePublic: boolean;
  destination: { id: string; name: string; slug: string };
  images: Array<{ url: string; sortOrder: number }>;
  roomTypes: Array<{ rates: HotelRateRow[] }>;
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
      data: rows.map((row) => this.toListItem(row, today)),
      meta: { page, pageSize, total },
    };
  }

  private toListItem(hotel: HotelListRow, today: string): PublicHotelListItemDto {
    const rates = hotel.roomTypes.flatMap((roomType) =>
      roomType.rates.map((rate) => ({
        price: rate.pricePerNight,
        validFrom: rate.validFrom === null ? null : toDateOnly(rate.validFrom),
        validTo: rate.validTo === null ? null : toDateOnly(rate.validTo),
      })),
    );

    return {
      id: hotel.id,
      name: hotel.name,
      destination: {
        id: hotel.destination.id,
        name: hotel.destination.name,
        slug: hotel.destination.slug,
      },
      address: hotel.address,
      starRating: hotel.starRating,
      amenities: hotel.amenities,
      coverImageUrl: pickCoverImageUrl(hotel.images),
      startingPrice: pickStartingPrice({
        isPricePublic: hotel.isPricePublic,
        today,
        rates,
      }),
    };
  }
}
