import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import type { ContentCreatorListResponseDto } from '../common/listing/content-creator.dto.js';
import { CREATOR_ORDER } from '../common/listing/content-creator.select.js';
import { createdByWhere } from '../common/listing/created-by.logic.js';
import {
  inOrNotIn,
  PRICE_STATUS_FLAGS,
  readValueFilter,
  statusWhere,
} from '../common/listing/list-filter.logic.js';
import { canSeeCostPrice } from '../common/rates/cost-price.logic.js';
import { saveWithFreeSlug } from '../common/slug/save-with-free-slug.js';
import { slugOrWord } from '../common/slug/slug.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateHotelDto } from './dto/create-hotel.dto.js';
import type { AdminHotelDetailDto, AdminHotelListResponseDto } from './dto/hotel-response.dto.js';
import {
  DEFAULT_HOTEL_PAGE,
  DEFAULT_HOTEL_PAGE_SIZE,
  type ListAdminHotelsQueryDto,
} from './dto/list-admin-hotels-query.dto.js';
import type { UpdateHotelDto } from './dto/update-hotel.dto.js';
import {
  HOTEL_DETAIL_SELECT,
  HOTEL_LIST_SELECT,
  toHotelDetail,
  toHotelListItem,
} from './hotel.mapper.js';
import {
  buildCreateHotelData,
  DESTINATION_LINK_MESSAGE,
  HOTEL_NOT_FOUND_MESSAGE,
  pickChanges,
  VENDOR_LINK_MESSAGE,
} from './hotels.logic.js';

const HOTEL_FIELDS = [
  'name',
  'address',
  'destinationId',
  'vendorId',
  'starRating',
  'amenities',
  'isPublished',
  'isPricePublic',
] as const;

type Links = { destinationId?: string; vendorId?: string | null };
type FieldIssue = { field: string; message: string };

function buildListWhere(query: ListAdminHotelsQueryDto): Prisma.HotelWhereInput {
  const filters: Prisma.HotelWhereInput[] = [
    { deletedAt: query.archived === true ? { not: null } : null },
  ];
  const destination = readValueFilter(query.destinationId, query.destinationIdMode);
  if (destination !== null) filters.push({ destinationId: inOrNotIn(destination) });
  if (query.vendorId !== undefined) filters.push({ vendorId: query.vendorId });
  filters.push(statusWhere(PRICE_STATUS_FLAGS, query.status, query.statusMode));
  const createdBy = createdByWhere(query.createdBy, query.createdByMode);
  if (createdBy !== null) filters.push(createdBy);
  const search = query.q?.trim();
  if (search !== undefined && search.length > 0)
    filters.push({ name: { contains: search, mode: 'insensitive' } });
  return { AND: filters };
}

@Injectable()
export class HotelsService {
  private readonly logger = new Logger(HotelsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListAdminHotelsQueryDto): Promise<AdminHotelListResponseDto> {
    const where = buildListWhere(query);
    const page = query.page ?? DEFAULT_HOTEL_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_HOTEL_PAGE_SIZE;
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.hotel.count({ where }),
      this.prisma.hotel.findMany({
        where,
        select: HOTEL_LIST_SELECT,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { data: rows.map(toHotelListItem), meta: { page, pageSize, total } };
  }

  async findOne(id: string, actor: SessionUser): Promise<AdminHotelDetailDto> {
    const row = await this.prisma.hotel.findFirst({
      where: { id, deletedAt: null },
      select: HOTEL_DETAIL_SELECT,
    });
    if (row === null) throw new NotFoundException(HOTEL_NOT_FOUND_MESSAGE);
    return toHotelDetail(row, canSeeCostPrice(actor.role));
  }

  /** M3-11 AC-5: everyone who added a hotel, archived ones included. */
  async listCreators(): Promise<ContentCreatorListResponseDto> {
    const data = await this.prisma.user.findMany({
      where: { createdHotels: { some: {} } },
      select: { id: true, name: true },
      orderBy: [...CREATOR_ORDER],
    });
    return { data };
  }

  async create(dto: CreateHotelDto, actor: SessionUser): Promise<AdminHotelDetailDto> {
    const data = buildCreateHotelData(dto);
    await this.checkLinks(data);
    // Archived hotels keep their slug, so they count as taken too.
    const row = await saveWithFreeSlug(slugOrWord(data.name, 'hotel'), {
      taken: (prefix) =>
        this.prisma.hotel.findMany({
          where: { slug: { startsWith: prefix } },
          select: { slug: true },
        }),
      save: (slug) =>
        this.prisma.hotel.create({
          data: { ...data, slug, createdById: actor.id },
          select: HOTEL_DETAIL_SELECT,
        }),
    });
    this.logger.log(
      `Hotel created hotelId=${row.id} destinationId=${data.destinationId} vendor=${data.vendorId === null ? 'none' : 'set'} published=${String(data.isPublished)} by=${actor.id}`,
    );
    return toHotelDetail(row, canSeeCostPrice(actor.role));
  }

  async update(id: string, dto: UpdateHotelDto, actor: SessionUser): Promise<AdminHotelDetailDto> {
    const changes = pickChanges({ ...dto }, HOTEL_FIELDS);
    if (!changes.ok) throw new BadRequestException(changes.message);
    await this.ensureActive(id);
    await this.checkLinks(changes.data as Links);
    const row = await this.prisma.hotel.update({
      where: { id },
      data: changes.data as Prisma.HotelUncheckedUpdateInput,
      select: HOTEL_DETAIL_SELECT,
    });
    this.logger.log(
      `Hotel updated hotelId=${id} fields=<${changes.fields.join(',')}> by=${actor.id}`,
    );
    return toHotelDetail(row, canSeeCostPrice(actor.role));
  }

  async archive(id: string, actor: SessionUser): Promise<AdminHotelDetailDto> {
    await this.ensureActive(id);
    const row = await this.prisma.hotel.update({
      where: { id },
      data: { deletedAt: new Date() },
      select: HOTEL_DETAIL_SELECT,
    });
    this.logger.log(`Hotel archived hotelId=${id} by=${actor.id}`);
    return toHotelDetail(row, canSeeCostPrice(actor.role));
  }

  private async ensureActive(id: string): Promise<void> {
    const found = await this.prisma.hotel.count({ where: { id, deletedAt: null } });
    if (found === 0) throw new NotFoundException(HOTEL_NOT_FOUND_MESSAGE);
  }

  /** The destination must be active; a vendor must be active and have the `hotel` type. */
  private async checkLinks(links: Links): Promise<void> {
    const issues: FieldIssue[] = [];
    if (links.destinationId !== undefined) {
      const found = await this.prisma.destination.count({
        where: { id: links.destinationId, deletedAt: null },
      });
      if (found === 0) issues.push({ field: 'destinationId', message: DESTINATION_LINK_MESSAGE });
    }
    if (links.vendorId !== undefined && links.vendorId !== null) {
      const found = await this.prisma.vendor.count({
        where: { id: links.vendorId, deletedAt: null, types: { has: 'hotel' } },
      });
      if (found === 0) issues.push({ field: 'vendorId', message: VENDOR_LINK_MESSAGE });
    }
    if (issues.length > 0)
      throw new BadRequestException({ message: 'Validation failed', errors: issues });
  }
}
