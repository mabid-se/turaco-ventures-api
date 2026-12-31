import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { resolvePage } from '../common/http/page-query.dto.js';
import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import { nextBookingRequestNumber } from '../common/numbering/next-yearly-number.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BOOKING_REQUEST_SELECT, toBookingRequest } from './booking-request.mapper.js';
import {
  BOOKING_REQUEST_NOT_FOUND_MESSAGE,
  DAILY_REQUEST_LIMIT,
  DUPLICATE_REQUEST_MESSAGE,
  ITEM_NOT_FOUND_MESSAGES,
  ONE_ITEM_MESSAGE,
  ONLY_PENDING_CANCEL_MESSAGE,
  canCustomerCancel,
  checkBookingDates,
  cleanNotes,
  pickBookingItem,
  type BookingItemKind,
} from './booking-requests.logic.js';
import type {
  BookingRequestDto,
  BookingRequestListDto,
} from './dto/booking-request-response.dto.js';
import type {
  CreateBookingRequestDto,
  ListMyBookingRequestsQueryDto,
} from './dto/create-booking-request.dto.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const ITEM_COLUMN = { trip: 'tripId', hotel: 'hotelId', vehicle: 'vehicleId' } as const;

function toDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/**
 * M5-04: the signed-in customer's booking requests. Every query is filtered by
 * the session user's id; a body never chooses the owner.
 */
@Injectable()
export class MeBookingRequestsService {
  private readonly logger = new Logger(MeBookingRequestsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(customerId: string, dto: CreateBookingRequestDto): Promise<BookingRequestDto> {
    const { item, travelEndDate } = this.validate(dto);
    await this.assertPublished(item.kind, item.id);

    const row = await this.prisma.$transaction(async (tx) => {
      // One customer at a time: the limit and the duplicate check see every earlier insert.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${customerId})::bigint)`;
      await this.assertUnderDailyLimit(tx, customerId);
      const itemWhere = { [ITEM_COLUMN[item.kind]]: item.id };
      const travelStartDate = toDate(dto.travelStartDate);
      const duplicate = await tx.bookingRequest.findFirst({
        where: {
          userId: customerId,
          ...itemWhere,
          travelStartDate,
          status: 'pending',
          deletedAt: null,
        },
        select: { id: true },
      });
      if (duplicate !== null) {
        throw new ConflictException(DUPLICATE_REQUEST_MESSAGE);
      }
      return tx.bookingRequest.create({
        data: {
          number: await nextBookingRequestNumber(tx),
          userId: customerId,
          ...itemWhere,
          travelStartDate,
          travelEndDate: travelEndDate === null ? null : toDate(travelEndDate),
          people: dto.people,
          notes: cleanNotes(dto.notes),
        },
        select: BOOKING_REQUEST_SELECT,
      });
    });

    this.logger.log(`Booking request created id=${row.id} kind=${item.kind} userId=${customerId}`);
    return toBookingRequest(row, true);
  }

  async list(
    customerId: string,
    query: ListMyBookingRequestsQueryDto,
  ): Promise<BookingRequestListDto> {
    const { page, pageSize, skip, take } = resolvePage(query);
    const where: Prisma.BookingRequestWhereInput = {
      userId: customerId,
      deletedAt: null,
      ...(query.status === undefined ? {} : { status: query.status }),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.bookingRequest.count({ where }),
      this.prisma.bookingRequest.findMany({
        where,
        select: BOOKING_REQUEST_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return {
      data: rows.map((row) => toBookingRequest(row, true)),
      meta: { page, pageSize, total },
    };
  }

  async findOne(customerId: string, id: string): Promise<BookingRequestDto> {
    const row = await this.prisma.bookingRequest.findFirst({
      where: { id, userId: customerId, deletedAt: null },
      select: BOOKING_REQUEST_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(BOOKING_REQUEST_NOT_FOUND_MESSAGE);
    }
    return toBookingRequest(row, true);
  }

  async cancel(customerId: string, id: string): Promise<BookingRequestDto> {
    const current = await this.findOne(customerId, id);
    if (!canCustomerCancel(current.status)) {
      throw new ConflictException(ONLY_PENDING_CANCEL_MESSAGE);
    }
    // The status condition makes a staff change at the same moment win or lose cleanly.
    const { count } = await this.prisma.bookingRequest.updateMany({
      where: { id, userId: customerId, deletedAt: null, status: 'pending' },
      data: { status: 'cancelled', cancelledAt: new Date() },
    });
    if (count === 0) {
      throw new ConflictException(ONLY_PENDING_CANCEL_MESSAGE);
    }
    this.logger.log(`Booking request cancelled id=${id} by customer userId=${customerId}`);
    return this.findOne(customerId, id);
  }

  /** AC-2 and AC-4, before any database read. */
  private validate(dto: CreateBookingRequestDto): {
    item: { kind: BookingItemKind; id: string };
    travelEndDate: string | null;
  } {
    const item = pickBookingItem(dto);
    if (item === null) {
      throw new BadRequestException({
        message: ONE_ITEM_MESSAGE,
        errors: [{ field: 'tripId', message: ONE_ITEM_MESSAGE }],
      });
    }
    const travelEndDate = dto.travelEndDate ?? null;
    const issues = checkBookingDates({
      travelStartDate: dto.travelStartDate,
      travelEndDate,
      today: toPakistanDateOnly(new Date()),
    });
    if (issues.length > 0) {
      throw new BadRequestException({ message: 'Validation failed', errors: issues });
    }
    return { item, travelEndDate };
  }

  private async assertPublished(kind: BookingItemKind, id: string): Promise<void> {
    const where = { id, isPublished: true, deletedAt: null };
    const select = { id: true };
    const finders: Record<BookingItemKind, () => Promise<{ id: string } | null>> = {
      trip: () => this.prisma.trip.findFirst({ where, select }),
      hotel: () => this.prisma.hotel.findFirst({ where, select }),
      vehicle: () => this.prisma.vehicle.findFirst({ where, select }),
    };
    const found = await finders[kind]();
    if (found === null) {
      throw new NotFoundException(ITEM_NOT_FOUND_MESSAGES[kind]);
    }
  }

  private async assertUnderDailyLimit(
    tx: Prisma.TransactionClient,
    customerId: string,
  ): Promise<void> {
    const recent = await tx.bookingRequest.count({
      where: { userId: customerId, createdAt: { gte: new Date(Date.now() - DAY_MS) } },
    });
    if (recent >= DAILY_REQUEST_LIMIT) {
      throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
