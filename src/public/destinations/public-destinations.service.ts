import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE } from './dto/list-public-destinations-query.dto.js';
import type { ListPublicDestinationsQueryDto } from './dto/list-public-destinations-query.dto.js';
import type {
  PublicDestinationDetailDto,
  PublicDestinationDetailResponseDto,
  PublicDestinationHotelDto,
  PublicDestinationListResponseDto,
} from './dto/public-destination-response.dto.js';
import { buildPaginationMeta, pickCoverImageUrl } from './public-destinations.logic.js';

interface DestinationListRow {
  id: string;
  name: string;
  slug: string;
  region: PublicDestinationDetailDto['region'];
  summary: string;
  bestSeason: string | null;
  isFeatured: boolean;
  images: Array<{ url: string; sortOrder: number }>;
  trips: Array<{ id: string }>;
}

interface DestinationDetailRow {
  id: string;
  name: string;
  slug: string;
  region: PublicDestinationDetailDto['region'];
  summary: string;
  description: string;
  bestSeason: string | null;
  travelTips: string | null;
  latitude: number | null;
  longitude: number | null;
  isFeatured: boolean;
  images: Array<{ id: string; url: string; sortOrder: number }>;
  attractions: Array<{
    id: string;
    name: string;
    description: string;
    imageUrl: string | null;
  }>;
  hotels: Array<{
    id: string;
    name: string;
    starRating: number | null;
    address: string;
    images: Array<{ url: string; sortOrder: number }>;
  }>;
}

/** Archived rows are never public, and unpublished rows are invisible. */
const PUBLIC_DESTINATION_WHERE: Prisma.DestinationWhereInput = {
  isPublished: true,
  deletedAt: null,
};

function buildListWhere(query: ListPublicDestinationsQueryDto): Prisma.DestinationWhereInput {
  const where: Prisma.DestinationWhereInput = { ...PUBLIC_DESTINATION_WHERE };

  if (query.region !== undefined) {
    where.region = query.region;
  }

  if (query.featured !== undefined) {
    where.isFeatured = query.featured;
  }

  const search = query.q?.trim();
  if (search !== undefined && search.length > 0) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { summary: { contains: search, mode: 'insensitive' } },
    ];
  }

  return where;
}

@Injectable()
export class PublicDestinationsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListPublicDestinationsQueryDto): Promise<PublicDestinationListResponseDto> {
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = buildListWhere(query);

    const [rows, total] = await Promise.all([
      this.prisma.destination.findMany({
        where,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          images: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } },
          trips: {
            where: { trip: { isPublished: true, deletedAt: null } },
            select: { id: true },
          },
        },
      }),
      this.prisma.destination.count({ where }),
    ]);

    return {
      data: rows.map((row) => this.toListItem(row)),
      meta: buildPaginationMeta({ page, pageSize, total }),
    };
  }

  private toListItem(destination: DestinationListRow) {
    return {
      id: destination.id,
      name: destination.name,
      slug: destination.slug,
      region: destination.region,
      summary: destination.summary,
      isFeatured: destination.isFeatured,
      coverImageUrl: pickCoverImageUrl(destination.images),
      bestSeason: destination.bestSeason,
      tripCount: destination.trips.length,
    };
  }

  async findBySlug(slug: string): Promise<PublicDestinationDetailResponseDto> {
    const destination = await this.prisma.destination.findFirst({
      where: { ...PUBLIC_DESTINATION_WHERE, slug },
      include: {
        images: {
          where: { deletedAt: null },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
        attractions: { where: { deletedAt: null }, orderBy: { name: 'asc' } },
        hotels: {
          where: { isPublished: true, deletedAt: null },
          orderBy: { name: 'asc' },
          include: { images: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } } },
        },
      },
    });

    if (destination === null) {
      throw new NotFoundException('Destination not found');
    }

    return { data: this.toDetail(destination) };
  }

  private toDetail(destination: DestinationDetailRow): PublicDestinationDetailDto {
    return {
      id: destination.id,
      name: destination.name,
      slug: destination.slug,
      region: destination.region,
      summary: destination.summary,
      description: destination.description,
      bestSeason: destination.bestSeason,
      travelTips: destination.travelTips,
      latitude: destination.latitude,
      longitude: destination.longitude,
      isFeatured: destination.isFeatured,
      images: destination.images.map((image) => ({
        id: image.id,
        url: image.url,
        sortOrder: image.sortOrder,
      })),
      attractions: destination.attractions.map((attraction) => ({
        id: attraction.id,
        name: attraction.name,
        description: attraction.description,
        imageUrl: attraction.imageUrl,
      })),
      hotels: destination.hotels.map((hotel) => this.toHotel(hotel)),
    };
  }

  private toHotel(hotel: DestinationDetailRow['hotels'][number]): PublicDestinationHotelDto {
    return {
      id: hotel.id,
      name: hotel.name,
      starRating: hotel.starRating,
      address: hotel.address,
      coverImageUrl: pickCoverImageUrl(hotel.images),
    };
  }
}
