import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { resolvePage } from '../common/http/page-query.dto.js';
import { inOrNotIn, readValueFilter } from '../common/listing/list-filter.logic.js';
import { phoneSearchDigits } from '../common/phone/phone.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { quotationScopeWhere } from '../quotations/quotation-queries.js';
import { QUOTATION_NOT_FOUND_MESSAGE } from '../quotations/quotations.logic.js';
import { ADMIN_BOOKING_REQUEST_SELECT, toAdminBookingRequest } from './booking-request.mapper.js';
import { BOOKING_REQUEST_NOT_FOUND_MESSAGE } from './booking-requests.logic.js';
import {
  NOTHING_TO_CHANGE_MESSAGE,
  QUOTATION_OTHER_CUSTOMER_MESSAGE,
  checkStaffChange,
  readCancelReason,
} from './booking-status.logic.js';
import type {
  AdminBookingRequestDto,
  AdminBookingRequestListDto,
  ListBookingRequestsQueryDto,
  UpdateBookingRequestDto,
} from './dto/admin-booking-request.dto.js';

type Where = Prisma.BookingRequestWhereInput;
const KIND_COLUMN = { trip: 'tripId', hotel: 'hotelId', vehicle: 'vehicleId' } as const;

function validationFailed(field: string, message: string): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: [{ field, message }] });
}

function kindWhere(query: ListBookingRequestsQueryDto): Where {
  const filter = readValueFilter(query.kind, query.kindMode);
  if (filter === null) {
    return {};
  }
  const chosen = filter.values.map((kind): Where => ({ [KIND_COLUMN[kind]]: { not: null } }));
  return filter.exclude ? { NOT: chosen } : { OR: chosen };
}

function searchWhere(q: string | undefined): Where {
  const text = q?.trim() ?? '';
  if (text.length === 0) {
    return {};
  }
  const digits = phoneSearchDigits(text);
  const contains = { contains: text, mode: 'insensitive' as const };
  const user: Prisma.UserWhereInput = {
    OR: [
      { name: contains },
      { email: contains },
      ...(digits === null ? [] : [{ phone: { contains: digits } }]),
    ],
  };
  return { OR: [{ user }, { number: contains }] };
}

/** M5-05: staff read every booking request; four roles confirm, cancel or link a quotation. */
@Injectable()
export class AdminBookingRequestsService {
  private readonly logger = new Logger(AdminBookingRequestsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListBookingRequestsQueryDto): Promise<AdminBookingRequestListDto> {
    const { page, pageSize, skip, take } = resolvePage(query);
    const status = readValueFilter(query.status, query.statusMode);
    const where: Where = {
      deletedAt: null,
      ...(status === null ? {} : { status: inOrNotIn(status) }),
      AND: [kindWhere(query), searchWhere(query.q)],
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.bookingRequest.count({ where }),
      this.prisma.bookingRequest.findMany({
        where,
        select: ADMIN_BOOKING_REQUEST_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { data: rows.map(toAdminBookingRequest), meta: { page, pageSize, total } };
  }

  async findOne(id: string): Promise<AdminBookingRequestDto> {
    const row = await this.prisma.bookingRequest.findFirst({
      where: { id, deletedAt: null },
      select: ADMIN_BOOKING_REQUEST_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(BOOKING_REQUEST_NOT_FOUND_MESSAGE);
    }
    return toAdminBookingRequest(row);
  }

  async update(
    id: string,
    dto: UpdateBookingRequestDto,
    actor: SessionUser,
  ): Promise<AdminBookingRequestDto> {
    const changes = this.readChanges(dto);
    const current = await this.prisma.bookingRequest.findFirst({
      where: { id, deletedAt: null },
      select: { status: true, userId: true },
    });
    if (current === null) {
      throw new NotFoundException(BOOKING_REQUEST_NOT_FOUND_MESSAGE);
    }
    if (dto.status !== undefined) {
      const refusal = checkStaffChange(current.status, dto.status);
      if (refusal !== null) {
        throw new ConflictException(refusal);
      }
    }
    if (typeof dto.quotationId === 'string') {
      await this.assertQuotationOf(dto.quotationId, current.userId, actor);
    }

    // The status condition: a change made at the same moment by someone else wins once.
    const { count } = await this.prisma.bookingRequest.updateMany({
      where: { id, deletedAt: null, status: current.status },
      data: { ...changes, updatedById: actor.id },
    });
    if (count === 0) {
      throw new ConflictException('This request was just changed; reload and try again');
    }
    this.logger.log(
      `Booking request updated id=${id} status=${dto.status ?? current.status} by=${actor.id}`,
    );
    return this.findOne(id);
  }

  /** Checks the body before any database read (empty body, cancel reason). */
  private readChanges(dto: UpdateBookingRequestDto): Prisma.BookingRequestUncheckedUpdateManyInput {
    if (dto.status === undefined && dto.quotationId === undefined) {
      throw validationFailed('status', NOTHING_TO_CHANGE_MESSAGE);
    }
    const changes: Prisma.BookingRequestUncheckedUpdateManyInput = {};
    if (dto.quotationId !== undefined) {
      changes.quotationId = dto.quotationId;
    }
    if (dto.status === 'confirmed') {
      changes.status = 'confirmed';
    }
    if (dto.status === 'cancelled') {
      const reason = readCancelReason(dto.cancelReason);
      if (!reason.ok) {
        throw validationFailed(reason.issue.field, reason.issue.message);
      }
      Object.assign(changes, {
        status: 'cancelled',
        cancelReason: reason.reason,
        cancelledAt: new Date(),
      });
    }
    return changes;
  }

  private async assertQuotationOf(
    quotationId: string,
    customerId: string,
    actor: SessionUser,
  ): Promise<void> {
    const quotation = await this.prisma.quotation.findFirst({
      where: { id: quotationId, deletedAt: null, ...quotationScopeWhere(actor) },
      select: { userId: true },
    });
    if (quotation === null) {
      throw new NotFoundException(QUOTATION_NOT_FOUND_MESSAGE);
    }
    if (quotation.userId !== customerId) {
      throw new UnprocessableEntityException(QUOTATION_OTHER_CUSTOMER_MESSAGE);
    }
  }
}
