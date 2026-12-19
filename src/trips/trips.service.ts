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
import { createdByWhere } from '../common/listing/created-by.logic.js';
import {
  FEATURED_STATUS_FLAGS,
  inOrNotIn,
  readValueFilter,
  statusWhere,
} from '../common/listing/list-filter.logic.js';
import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import { pickFreeSlug } from '../common/slug/slug.logic.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTripDto } from './dto/create-trip.dto.js';
import {
  DEFAULT_TRIP_PAGE,
  DEFAULT_TRIP_PAGE_SIZE,
  type ListAdminTripsQueryDto,
} from './dto/list-admin-trips-query.dto.js';
import type { AdminTripDetailDto, AdminTripListResponseDto } from './dto/trip-response.dto.js';
import type { UpdateTripDto } from './dto/update-trip.dto.js';
import {
  toTripDetail,
  toTripListItem,
  TRIP_DETAIL_SELECT,
  TRIP_LIST_SELECT,
  type TripDetailRow,
} from './trip.mapper.js';
import {
  buildCreateTripData,
  buildUpdateTripData,
  DESTINATIONS_MESSAGE,
  TRIP_NOT_FOUND_MESSAGE,
  TRIP_SLUG_CONFLICT_MESSAGE,
  type FieldIssue,
  type TripWriteData,
} from './trips.logic.js';

/** The public order (M1-02), with the id last so pages never overlap. */
const TRIP_ORDER = [{ sortOrder: 'asc' }, { title: 'asc' }, { id: 'asc' }] as const;
const MAX_SLUG_ATTEMPTS = 3;

function validationError(issues: FieldIssue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: issues });
}

function isPrismaError(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

function buildListWhere(query: ListAdminTripsQueryDto): Prisma.TripWhereInput {
  const filters: Prisma.TripWhereInput[] = [
    { deletedAt: query.archived === true ? { not: null } : null },
  ];
  const category = readValueFilter(query.category, query.categoryMode);
  if (category !== null) {
    const hasAny: Prisma.TripWhereInput = { categories: { hasSome: category.values } };
    filters.push(category.exclude ? { NOT: hasAny } : hasAny);
  }
  const type = readValueFilter(query.type, query.typeMode);
  if (type !== null) filters.push({ type: inOrNotIn(type) });
  if (query.destinationId !== undefined)
    filters.push({ destinations: { some: { destinationId: query.destinationId } } });
  filters.push(statusWhere(FEATURED_STATUS_FLAGS, query.status, query.statusMode));
  const createdBy = createdByWhere(query.createdBy, query.createdByMode);
  if (createdBy !== null) filters.push(createdBy);
  const search = query.q?.trim();
  if (search !== undefined && search.length > 0)
    filters.push({
      OR: [
        { title: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
      ],
    });
  return { AND: filters };
}

/** Replaces the set of linked destinations: links left out are removed, new ones added. */
function replaceLinks(destinationIds: string[]): Prisma.TripUpdateInput['destinations'] {
  return {
    deleteMany: { destinationId: { notIn: destinationIds } },
    createMany: {
      data: destinationIds.map((destinationId) => ({ destinationId })),
      skipDuplicates: true,
    },
  };
}

@Injectable()
export class TripsService {
  private readonly logger = new Logger(TripsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListAdminTripsQueryDto): Promise<AdminTripListResponseDto> {
    const where = buildListWhere(query);
    const page = query.page ?? DEFAULT_TRIP_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_TRIP_PAGE_SIZE;
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.trip.count({ where }),
      this.prisma.trip.findMany({
        where,
        select: TRIP_LIST_SELECT,
        orderBy: [...TRIP_ORDER],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    const today = toPakistanDateOnly(new Date());
    return {
      data: rows.map((row) => toTripListItem(row, today)),
      meta: { page, pageSize, total },
    };
  }

  async findOne(id: string): Promise<AdminTripDetailDto> {
    const row = await this.prisma.trip.findFirst({
      where: { id, deletedAt: null },
      select: TRIP_DETAIL_SELECT,
    });
    if (row === null) throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
    return toTripDetail(row);
  }

  /** M3-11 AC-5: everyone who added a trip, archived ones included. */
  async listCreators(): Promise<ContentCreatorListResponseDto> {
    const data = await this.prisma.user.findMany({
      where: { createdTrips: { some: {} } },
      select: { id: true, name: true },
      orderBy: [...CREATOR_ORDER],
    });
    return { data };
  }

  async create(dto: CreateTripDto, actor: SessionUser): Promise<AdminTripDetailDto> {
    const built = buildCreateTripData(dto);
    if (!built.ok) throw validationError(built.issues);
    await this.checkDestinations(built.destinationIds);
    const row = await this.insertWithSlug(
      { ...built.data, createdById: actor.id },
      built.destinationIds,
      built.slugGenerated,
    );
    this.logger.log(
      `Trip created tripId=${row.id} slug=${row.slug} categories=<${row.categories.join(',')}> destinations=${String(built.destinationIds.length)} published=${String(row.isPublished)} by=${actor.id}`,
    );
    return toTripDetail(row);
  }

  async update(id: string, dto: UpdateTripDto, actor: SessionUser): Promise<AdminTripDetailDto> {
    const built = buildUpdateTripData(dto);
    if (!built.ok)
      throw 'message' in built
        ? new BadRequestException(built.message)
        : validationError(built.issues);
    await this.ensureActive(id);
    if (built.destinationIds !== undefined) await this.checkDestinations(built.destinationIds);
    const data: Prisma.TripUpdateInput = { ...built.data };
    if (built.destinationIds !== undefined) data.destinations = replaceLinks(built.destinationIds);
    const row = await this.updateActive(id, data);
    this.logger.log(
      `Trip updated tripId=${id} slug=${row.slug} fields=<${built.fields.join(',')}> by=${actor.id}`,
    );
    return toTripDetail(row);
  }

  /** Soft delete: the row, its images, links and departures stay; every route then answers 404. */
  async archive(id: string, actor: SessionUser): Promise<AdminTripDetailDto> {
    const row = await this.updateActive(id, { deletedAt: new Date() });
    this.logger.log(`Trip archived tripId=${id} slug=${row.slug} by=${actor.id}`);
    return toTripDetail(row);
  }

  private async ensureActive(id: string): Promise<void> {
    const found = await this.prisma.trip.count({ where: { id, deletedAt: null } });
    if (found === 0) throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
  }

  /** Every linked destination must exist and not be archived; unpublished is fine (Q2). */
  private async checkDestinations(destinationIds: string[]): Promise<void> {
    const found = await this.prisma.destination.count({
      where: { id: { in: destinationIds }, deletedAt: null },
    });
    if (found !== destinationIds.length)
      throw validationError([{ field: 'destinationIds', message: DESTINATIONS_MESSAGE }]);
  }

  /**
   * Saves the trip and its destination links in one insert. A made-up slug that
   * another save takes at the same moment is picked again, up to three times.
   */
  private async insertWithSlug(
    data: TripWriteData & { createdById: string },
    destinationIds: string[],
    generated: boolean,
  ): Promise<TripDetailRow> {
    for (let attempt = 1; attempt <= MAX_SLUG_ATTEMPTS; attempt += 1) {
      const slug = generated ? await this.nextSlug(data.slug) : data.slug;
      try {
        return await this.prisma.trip.create({
          data: {
            ...data,
            slug,
            destinations: {
              createMany: { data: destinationIds.map((destinationId) => ({ destinationId })) },
            },
          },
          select: TRIP_DETAIL_SELECT,
        });
      } catch (error) {
        if (!isPrismaError(error, 'P2002')) throw error;
        if (!generated) break;
      }
    }
    throw new ConflictException(TRIP_SLUG_CONFLICT_MESSAGE);
  }

  /** Archived trips keep their slug, so they count as taken too. */
  private async nextSlug(base: string): Promise<string> {
    const rows = await this.prisma.trip.findMany({
      where: { slug: { startsWith: base } },
      select: { slug: true },
    });
    return pickFreeSlug(
      base,
      rows.map((row) => row.slug),
    );
  }

  private async updateActive(id: string, data: Prisma.TripUpdateInput): Promise<TripDetailRow> {
    try {
      return await this.prisma.trip.update({
        where: { id, deletedAt: null },
        data,
        select: TRIP_DETAIL_SELECT,
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025')) throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
      if (isPrismaError(error, 'P2002')) throw new ConflictException(TRIP_SLUG_CONFLICT_MESSAGE);
      throw error;
    }
  }
}
