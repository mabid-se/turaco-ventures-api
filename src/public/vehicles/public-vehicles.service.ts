import { Injectable } from '@nestjs/common';
import {
  pickCoverImageUrl,
  pickStartingPrice,
  toDateOnly,
  toPakistanDateOnly,
} from '../../common/listing/public-listing.logic.js';
import type { Prisma, VehicleType } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ListPublicVehiclesQueryDto } from './dto/list-public-vehicles-query.dto.js';
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE } from './dto/list-public-vehicles-query.dto.js';
import type {
  PublicVehicleListItemDto,
  PublicVehicleListResponseDto,
} from './dto/public-vehicle-response.dto.js';

interface VehicleListRow {
  id: string;
  name: string;
  type: VehicleType;
  capacity: number;
  description: string;
  features: string[];
  isPricePublic: boolean;
  images: Array<{ id: string; url: string; sortOrder: number; caption: string | null }>;
  rates: Array<{ pricePerDay: number; validFrom: Date | null; validTo: Date | null }>;
}

/** Archived rows are never public, and unpublished rows are invisible. */
function buildListWhere(query: ListPublicVehiclesQueryDto): Prisma.VehicleWhereInput {
  const where: Prisma.VehicleWhereInput = { isPublished: true, deletedAt: null };

  if (query.type !== undefined) {
    where.type = query.type;
  }

  return where;
}

@Injectable()
export class PublicVehiclesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListPublicVehiclesQueryDto): Promise<PublicVehicleListResponseDto> {
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = buildListWhere(query);

    const [rows, total] = await Promise.all([
      this.prisma.vehicle.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          images: {
            where: { deletedAt: null },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          },
          rates: {
            where: { deletedAt: null },
            select: { pricePerDay: true, validFrom: true, validTo: true },
          },
        },
      }),
      this.prisma.vehicle.count({ where }),
    ]);

    const today = toPakistanDateOnly(new Date());

    return {
      data: rows.map((row) => this.toListItem(row, today)),
      meta: { page, pageSize, total },
    };
  }

  private toListItem(vehicle: VehicleListRow, today: string): PublicVehicleListItemDto {
    return {
      id: vehicle.id,
      name: vehicle.name,
      type: vehicle.type,
      capacity: vehicle.capacity,
      description: vehicle.description,
      features: vehicle.features,
      coverImageUrl: pickCoverImageUrl(vehicle.images),
      images: vehicle.images.map((image) => ({
        id: image.id,
        url: image.url,
        sortOrder: image.sortOrder,
        caption: image.caption,
      })),
      startingPrice: pickStartingPrice({
        isPricePublic: vehicle.isPricePublic,
        today,
        rates: vehicle.rates.map((rate) => ({
          price: rate.pricePerDay,
          validFrom: rate.validFrom === null ? null : toDateOnly(rate.validFrom),
          validTo: rate.validTo === null ? null : toDateOnly(rate.validTo),
        })),
      }),
    };
  }
}
