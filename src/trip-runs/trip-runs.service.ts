import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import { resolvePage } from '../common/http/page-query.dto.js';
import { inOrNotIn, readValueFilter } from '../common/listing/list-filter.logic.js';
import { nextTripRunNumber } from '../common/numbering/next-yearly-number.js';
import { Prisma } from '../generated/prisma/client.js';
import { resolveAssigneeSelection } from '../leads/lead-list.logic.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateTripRunDto,
  ListTripRunsQueryDto,
  UpdateTripRunDto,
} from './dto/trip-run-request.dto.js';
import type { TripRunDto, TripRunListDto } from './dto/trip-run-response.dto.js';
import { loadTripRunSource } from './trip-run-sources.js';
import { TRIP_RUN_SELECT, fromDateOnly, toDateOnly, toTripRun } from './trip-run.mapper.js';
import {
  DEPARTURE_HAS_RUN_MESSAGE,
  NOTHING_TO_CHANGE_MESSAGE,
  ONE_SOURCE_MESSAGE,
  QUOTATION_HAS_RUN_MESSAGE,
  TRIP_RUN_NOT_FOUND_MESSAGE,
  checkDates,
  checkStatusChange,
  resolveTripRunFields,
  type FieldIssue,
} from './trip-runs.logic.js';

type Where = Prisma.TripRunWhereInput;

function validationFailed(issue: FieldIssue): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: [issue] });
}

function searchWhere(q: string | undefined): Where {
  const text = q?.trim() ?? '';
  if (text.length === 0) {
    return {};
  }
  const contains = { contains: text, mode: 'insensitive' as const };
  return { OR: [{ title: contains }, { customerName: contains }, { number: contains }] };
}

function startDateWhere(query: ListTripRunsQueryDto): Where {
  if (query.from === undefined && query.to === undefined) {
    return {};
  }
  return {
    startDate: {
      ...(query.from === undefined ? {} : { gte: fromDateOnly(query.from) }),
      ...(query.to === undefined ? {} : { lte: fromDateOnly(query.to) }),
    },
  };
}

/** M6-01b AC-8: `me`, `none` or user ids against the live staff list, as leads `assignee`. */
function staffWhere(query: ListTripRunsQueryDto, actorId: string): Where {
  const selection = resolveAssigneeSelection(query.staff, actorId);
  if (selection === null) {
    return {};
  }
  const live = { deletedAt: null };
  const anyOf = { ...live, userId: { in: selection.userIds } };
  if (query.staffMode === 'exclude') {
    const parts: Where[] = [{ staff: { none: anyOf } }];
    if (selection.none) {
      parts.push({ staff: { some: live } });
    }
    return { AND: parts };
  }
  const parts: Where[] = [{ staff: { some: anyOf } }];
  if (selection.none) {
    parts.push({ staff: { none: live } });
  }
  return { OR: parts };
}

function isUniqueClash(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** M6-01: trip runs. Everyone on staff reads; operations and the super admin write. */
@Injectable()
export class TripRunsService {
  private readonly logger = new Logger(TripRunsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListTripRunsQueryDto, actor: SessionUser): Promise<TripRunListDto> {
    const { page, pageSize, skip, take } = resolvePage(query);
    const status = readValueFilter(query.status, query.statusMode);
    const where: Where = {
      deletedAt: null,
      ...(status === null ? {} : { status: inOrNotIn(status) }),
      AND: [searchWhere(query.q), startDateWhere(query), staffWhere(query, actor.id)],
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.tripRun.count({ where }),
      this.prisma.tripRun.findMany({
        where,
        select: TRIP_RUN_SELECT,
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { data: rows.map(toTripRun), meta: { page, pageSize, total } };
  }

  async findOne(id: string): Promise<TripRunDto> {
    const row = await this.prisma.tripRun.findFirst({
      where: { id, deletedAt: null },
      select: TRIP_RUN_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(TRIP_RUN_NOT_FOUND_MESSAGE);
    }
    return toTripRun(row);
  }

  async create(dto: CreateTripRunDto, actor: SessionUser): Promise<TripRunDto> {
    if (dto.quotationId !== undefined && dto.departureId !== undefined) {
      throw validationFailed({ field: 'departureId', message: ONE_SOURCE_MESSAGE });
    }
    const source = await loadTripRunSource(this.prisma, dto);
    const resolved = resolveTripRunFields(dto, source.defaults);
    if (!resolved.ok) {
      throw validationFailed(resolved.issue);
    }
    const { fields } = resolved;
    const data = {
      ...fields,
      startDate: fromDateOnly(fields.startDate),
      endDate: fromDateOnly(fields.endDate),
      notes: dto.notes ?? null,
      ...source.links,
      createdById: actor.id,
      // Q3 A: an operations creator goes on the staff list; the super admin
      // sees every run anyway, so is not added.
      ...(hasPermission(actor.role, 'expenses:read:all')
        ? {}
        : { staff: { create: { userId: actor.id, addedById: actor.id } } }),
    };
    try {
      const row = await this.prisma.$transaction(async (tx) =>
        tx.tripRun.create({
          data: { ...data, number: await nextTripRunNumber(tx) },
          select: TRIP_RUN_SELECT,
        }),
      );
      this.logger.log(`Trip run created id=${row.id} by=${actor.id}`);
      return toTripRun(row);
    } catch (error) {
      // The database keeps one active run per quotation and per departure (two clicks at once).
      if (isUniqueClash(error)) {
        throw new ConflictException(
          dto.quotationId === undefined ? DEPARTURE_HAS_RUN_MESSAGE : QUOTATION_HAS_RUN_MESSAGE,
        );
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateTripRunDto, actor: SessionUser): Promise<TripRunDto> {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw validationFailed({ field: 'title', message: NOTHING_TO_CHANGE_MESSAGE });
    }
    const current = await this.prisma.tripRun.findFirst({
      where: { id, deletedAt: null },
      select: { status: true, startDate: true, endDate: true },
    });
    if (current === null) {
      throw new NotFoundException(TRIP_RUN_NOT_FOUND_MESSAGE);
    }
    if (dto.status !== undefined) {
      const refusal = checkStatusChange(current.status, dto.status);
      if (refusal !== null) {
        throw new ConflictException(refusal);
      }
    }
    const startDate = dto.startDate ?? toDateOnly(current.startDate);
    const endDate = dto.endDate ?? toDateOnly(current.endDate);
    const dateIssue = checkDates(startDate, endDate);
    if (dateIssue !== null) {
      throw validationFailed(dateIssue);
    }

    // The status condition: a change made at the same moment by someone else wins once.
    const { count } = await this.prisma.tripRun.updateMany({
      where: { id, deletedAt: null, status: current.status },
      data: {
        title: dto.title,
        customerName: dto.customerName,
        peopleCount: dto.peopleCount,
        notes: dto.notes,
        status: dto.status,
        startDate: fromDateOnly(startDate),
        endDate: fromDateOnly(endDate),
      },
    });
    if (count === 0) {
      throw new ConflictException('This trip run was just changed; reload and try again');
    }
    this.logger.log(
      `Trip run updated id=${id} status=${dto.status ?? current.status} by=${actor.id}`,
    );
    return this.findOne(id);
  }

  async archive(id: string, actor: SessionUser): Promise<void> {
    const { count } = await this.prisma.tripRun.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (count === 0) {
      throw new NotFoundException(TRIP_RUN_NOT_FOUND_MESSAGE);
    }
    this.logger.log(`Trip run archived id=${id} by=${actor.id}`);
  }
}
