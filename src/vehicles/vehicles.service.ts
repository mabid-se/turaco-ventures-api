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
import type { CreateVehicleDto } from './dto/create-vehicle.dto.js';
import {
  DEFAULT_VEHICLE_PAGE,
  DEFAULT_VEHICLE_PAGE_SIZE,
  type ListAdminVehiclesQueryDto,
} from './dto/list-admin-vehicles-query.dto.js';
import type { UpdateVehicleDto } from './dto/update-vehicle.dto.js';
import type {
  AdminVehicleDetailDto,
  AdminVehicleListResponseDto,
} from './dto/vehicle-response.dto.js';
import {
  toVehicleDetail,
  toVehicleListItem,
  VEHICLE_DETAIL_SELECT,
  VEHICLE_LIST_SELECT,
} from './vehicle.mapper.js';
import {
  buildCreateVehicleData,
  pickChanges,
  VEHICLE_NOT_FOUND_MESSAGE,
  VENDOR_LINK_MESSAGE,
} from './vehicles.logic.js';

/** The PATCH fields in a fixed order, so log lines list them the same way every time. */
const VEHICLE_FIELDS = [
  'name',
  'type',
  'capacity',
  'description',
  'features',
  'vendorId',
  'isPublished',
  'isPricePublic',
] as const;

function buildListWhere(query: ListAdminVehiclesQueryDto): Prisma.VehicleWhereInput {
  const filters: Prisma.VehicleWhereInput[] = [
    { deletedAt: query.archived === true ? { not: null } : null },
  ];
  const type = readValueFilter(query.type, query.typeMode);
  if (type !== null) filters.push({ type: inOrNotIn(type) });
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
export class VehiclesService {
  private readonly logger = new Logger(VehiclesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListAdminVehiclesQueryDto): Promise<AdminVehicleListResponseDto> {
    const where = buildListWhere(query);
    const page = query.page ?? DEFAULT_VEHICLE_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_VEHICLE_PAGE_SIZE;
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.vehicle.count({ where }),
      this.prisma.vehicle.findMany({
        where,
        select: VEHICLE_LIST_SELECT,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { data: rows.map(toVehicleListItem), meta: { page, pageSize, total } };
  }

  async findOne(id: string, actor: SessionUser): Promise<AdminVehicleDetailDto> {
    const row = await this.prisma.vehicle.findFirst({
      where: { id, deletedAt: null },
      select: VEHICLE_DETAIL_SELECT,
    });
    if (row === null) throw new NotFoundException(VEHICLE_NOT_FOUND_MESSAGE);
    return toVehicleDetail(row, canSeeCostPrice(actor.role));
  }

  /** M3-11 AC-5: everyone who added a vehicle, archived ones included. */
  async listCreators(): Promise<ContentCreatorListResponseDto> {
    const data = await this.prisma.user.findMany({
      where: { createdVehicles: { some: {} } },
      select: { id: true, name: true },
      orderBy: [...CREATOR_ORDER],
    });
    return { data };
  }

  async create(dto: CreateVehicleDto, actor: SessionUser): Promise<AdminVehicleDetailDto> {
    const data = buildCreateVehicleData(dto);
    await this.checkVendor(data.vendorId);
    // Archived vehicles keep their slug, so they count as taken too.
    const row = await saveWithFreeSlug(slugOrWord(data.name, 'vehicle'), {
      taken: (prefix) =>
        this.prisma.vehicle.findMany({
          where: { slug: { startsWith: prefix } },
          select: { slug: true },
        }),
      save: (slug) =>
        this.prisma.vehicle.create({
          data: { ...data, slug, createdById: actor.id },
          select: VEHICLE_DETAIL_SELECT,
        }),
    });
    this.logger.log(
      `Vehicle created vehicleId=${row.id} type=${data.type} vendor=${data.vendorId === null ? 'none' : 'set'} published=${String(data.isPublished)} by=${actor.id}`,
    );
    return toVehicleDetail(row, canSeeCostPrice(actor.role));
  }

  async update(
    id: string,
    dto: UpdateVehicleDto,
    actor: SessionUser,
  ): Promise<AdminVehicleDetailDto> {
    const changes = pickChanges({ ...dto }, VEHICLE_FIELDS);
    if (!changes.ok) throw new BadRequestException(changes.message);
    await this.ensureActive(id);
    await this.checkVendor(dto.vendorId);
    const row = await this.prisma.vehicle.update({
      where: { id },
      data: changes.data as Prisma.VehicleUncheckedUpdateInput,
      select: VEHICLE_DETAIL_SELECT,
    });
    this.logger.log(
      `Vehicle updated vehicleId=${id} fields=<${changes.fields.join(',')}> by=${actor.id}`,
    );
    return toVehicleDetail(row, canSeeCostPrice(actor.role));
  }

  /** Soft delete: the row, its images and its rates stay; every route then answers 404. */
  async archive(id: string, actor: SessionUser): Promise<AdminVehicleDetailDto> {
    await this.ensureActive(id);
    const row = await this.prisma.vehicle.update({
      where: { id },
      data: { deletedAt: new Date() },
      select: VEHICLE_DETAIL_SELECT,
    });
    this.logger.log(`Vehicle archived vehicleId=${id} by=${actor.id}`);
    return toVehicleDetail(row, canSeeCostPrice(actor.role));
  }

  private async ensureActive(id: string): Promise<void> {
    const found = await this.prisma.vehicle.count({ where: { id, deletedAt: null } });
    if (found === 0) throw new NotFoundException(VEHICLE_NOT_FOUND_MESSAGE);
  }

  /** A linked vendor must be active and have the `transport` type (decision Q1). */
  private async checkVendor(vendorId: string | null | undefined): Promise<void> {
    if (vendorId === undefined || vendorId === null) return;
    const found = await this.prisma.vendor.count({
      where: { id: vendorId, deletedAt: null, types: { has: 'transport' } },
    });
    if (found === 0)
      throw new BadRequestException({
        message: 'Validation failed',
        errors: [{ field: 'vendorId', message: VENDOR_LINK_MESSAGE }],
      });
  }
}
