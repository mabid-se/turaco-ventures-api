import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import type { ContentCreatorListResponseDto } from '../common/listing/content-creator.dto.js';
import { CREATOR_ORDER } from '../common/listing/content-creator.select.js';
import { pickFreeSlug } from '../common/slug/slug.logic.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { describeDestinationChange, type DestinationSnapshot } from './destination-audit.logic.js';
import { buildAdminDestinationWhere } from './destination-filters.js';
import {
  DESTINATION_DETAIL_SELECT,
  DESTINATION_LIST_SELECT,
  DESTINATION_SNAPSHOT_SELECT,
  toAdminDestinationDetail,
  toAdminDestinationListItem,
  type DestinationDetailRow,
  type DestinationSnapshotRow,
} from './destination.mapper.js';
import type {
  DestinationFieldIssue,
  DestinationUpdateData,
  DestinationWriteData,
} from './destination.types.js';
import {
  DESTINATION_NOT_FOUND_MESSAGE,
  DESTINATION_SLUG_CONFLICT_MESSAGE,
  buildCreateDestinationData,
  buildUpdateDestinationData,
} from './destinations.logic.js';
import type { CreateDestinationDto } from './dto/create-destination.dto.js';
import type {
  AdminDestinationDetailDto,
  AdminDestinationListResponseDto,
} from './dto/destination-response.dto.js';
import {
  DEFAULT_DESTINATION_PAGE,
  DEFAULT_DESTINATION_PAGE_SIZE,
  type ListAdminDestinationsQueryDto,
} from './dto/list-admin-destinations-query.dto.js';
import type { UpdateDestinationDto } from './dto/update-destination.dto.js';

const DESTINATION_ORDER = [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }] as const;

function validationError(issues: DestinationFieldIssue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: issues });
}

function isPrismaError(
  error: unknown,
  code: string,
): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

function asCreateData(
  data: DestinationWriteData,
  createdById: string,
): Prisma.DestinationUncheckedCreateInput {
  return { ...data, createdById };
}

function asUpdateData(data: DestinationUpdateData): Prisma.DestinationUpdateInput {
  return data;
}

function snapshot(row: DestinationSnapshotRow): DestinationSnapshot {
  return {
    name: row.name,
    slug: row.slug,
    region: row.region,
    summary: row.summary,
    description: row.description,
    seasonMonths: row.seasonMonths,
    travelTips: row.travelTips,
    latitude: row.latitude,
    longitude: row.longitude,
    isFeatured: row.isFeatured,
    isPublished: row.isPublished,
    sortOrder: row.sortOrder,
  };
}

@Injectable()
export class DestinationsService {
  private readonly logger = new Logger(DestinationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListAdminDestinationsQueryDto): Promise<AdminDestinationListResponseDto> {
    const where = buildAdminDestinationWhere(query);
    const page = query.page ?? DEFAULT_DESTINATION_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_DESTINATION_PAGE_SIZE;
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.destination.count({ where }),
      this.prisma.destination.findMany({
        where,
        select: DESTINATION_LIST_SELECT,
        orderBy: [...DESTINATION_ORDER],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { data: rows.map(toAdminDestinationListItem), meta: { page, pageSize, total } };
  }

  async findOne(id: string): Promise<AdminDestinationDetailDto> {
    const row = await this.prisma.destination.findFirst({
      where: { id, deletedAt: null },
      select: DESTINATION_DETAIL_SELECT,
    });
    if (row === null) throw new NotFoundException(DESTINATION_NOT_FOUND_MESSAGE);
    return toAdminDestinationDetail(row);
  }

  async create(dto: CreateDestinationDto, actor: SessionUser): Promise<AdminDestinationDetailDto> {
    const result = buildCreateDestinationData(dto);
    if (!result.ok) throw validationError(result.issues);
    const generated = dto.slug === undefined;
    const row = await this.insertWithSlug(result.data, generated, actor.id);
    this.logger.log(
      `Destination created destinationId=${row.id} slug=${row.slug} region=${row.region} published=${String(row.isPublished)} by=${actor.id}`,
    );
    return toAdminDestinationDetail(row);
  }

  /** M3-11 AC-5: everyone who added a destination, archived ones included. */
  async listCreators(): Promise<ContentCreatorListResponseDto> {
    const data = await this.prisma.user.findMany({
      where: { createdDestinations: { some: {} } },
      select: { id: true, name: true },
      orderBy: [...CREATOR_ORDER],
    });
    return { data };
  }

  async update(
    id: string,
    dto: UpdateDestinationDto,
    actor: SessionUser,
  ): Promise<AdminDestinationDetailDto> {
    const result = buildUpdateDestinationData(dto);
    if (!result.ok) throw validationError(result.issues);
    const before = await this.loadSnapshot(id);
    const row = await this.updateActive(id, asUpdateData(result.data));
    const changed = describeDestinationChange(snapshot(before), row);
    this.logger.log(
      `Destination updated destinationId=${id} fields=<${changed.join(',')}> by=${actor.id}`,
    );
    return toAdminDestinationDetail(row);
  }

  async archive(id: string, actor: SessionUser): Promise<AdminDestinationDetailDto> {
    const row = await this.updateActive(id, { deletedAt: new Date() });
    this.logger.log(`Destination archived destinationId=${id} by=${actor.id}`);
    return toAdminDestinationDetail(row);
  }

  private async insertWithSlug(
    data: DestinationWriteData,
    generated: boolean,
    createdById: string,
  ): Promise<DestinationDetailRow> {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const slug = generated ? await this.nextSlug(data.slug) : data.slug;
      try {
        return await this.prisma.destination.create({
          data: asCreateData({ ...data, slug }, createdById),
          select: DESTINATION_DETAIL_SELECT,
        });
      } catch (error) {
        if (!isPrismaError(error, 'P2002')) throw error;
        if (!generated || attempt === 3)
          throw new ConflictException(DESTINATION_SLUG_CONFLICT_MESSAGE);
      }
    }
    throw new ConflictException(DESTINATION_SLUG_CONFLICT_MESSAGE);
  }

  private async nextSlug(base: string): Promise<string> {
    const rows = await this.prisma.destination.findMany({
      where: { slug: { startsWith: base } },
      select: { slug: true },
    });
    return pickFreeSlug(
      base,
      rows.map((row) => row.slug),
    );
  }

  private async updateActive(
    id: string,
    data: Prisma.DestinationUpdateInput,
  ): Promise<DestinationDetailRow> {
    try {
      return await this.prisma.destination.update({
        where: { id, deletedAt: null },
        data,
        select: DESTINATION_DETAIL_SELECT,
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025')) throw new NotFoundException(DESTINATION_NOT_FOUND_MESSAGE);
      if (isPrismaError(error, 'P2002'))
        throw new ConflictException(DESTINATION_SLUG_CONFLICT_MESSAGE);
      throw error;
    }
  }

  private async loadSnapshot(id: string): Promise<DestinationSnapshotRow> {
    const row = await this.prisma.destination.findFirst({
      where: { id, deletedAt: null },
      select: DESTINATION_SNAPSHOT_SELECT,
    });
    if (row === null) throw new NotFoundException(DESTINATION_NOT_FOUND_MESSAGE);
    return row;
  }
}
