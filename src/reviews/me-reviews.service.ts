import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { resolvePage, type PageQueryDto } from '../common/http/page-query.dto.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateReviewDto,
  MyReviewDto,
  MyReviewListDto,
  UpdateReviewDto,
} from './dto/my-review.dto.js';
import { MY_REVIEW_SELECT, toMyReview } from './review.mapper.js';
import {
  DAILY_REVIEW_LIMIT,
  PUBLISHED_LOCKED_MESSAGE,
  REVIEW_NOT_FOUND_MESSAGE,
  TRIP_NOT_FOUND_MESSAGE,
  canCustomerChange,
  checkReviewText,
  duplicateReviewMessage,
} from './reviews.logic.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const CHANGEABLE: Prisma.EnumReviewStatusFilter = { in: ['pending', 'rejected'] };

function validationFailed(field: string, message: string): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: [{ field, message }] });
}

function readText(value: string): string {
  const checked = checkReviewText(value);
  if (!checked.ok) {
    throw validationFailed(checked.issue.field, checked.issue.message);
  }
  return checked.text;
}

/**
 * M5-07: the signed-in customer's own reviews. Every query is filtered by the
 * session user's id. New and edited reviews wait for staff (`pending`).
 */
@Injectable()
export class MeReviewsService {
  private readonly logger = new Logger(MeReviewsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(customerId: string, dto: CreateReviewDto): Promise<MyReviewDto> {
    const text = readText(dto.text);
    const tripId = dto.tripId ?? null;
    if (tripId !== null) {
      const trip = await this.prisma.trip.findFirst({
        where: { id: tripId, isPublished: true, deletedAt: null },
        select: { id: true },
      });
      if (trip === null) {
        throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
      }
    }

    try {
      const row = await this.prisma.$transaction(async (tx) => {
        // One customer at a time, so the daily limit counts every earlier post.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${customerId})::bigint)`;
        const recent = await tx.review.count({
          where: { userId: customerId, createdAt: { gte: new Date(Date.now() - DAY_MS) } },
        });
        if (recent >= DAILY_REVIEW_LIMIT) {
          throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
        }
        return tx.review.create({
          data: {
            userId: customerId,
            tripId,
            rating: dto.rating,
            text,
            travelMonth: dto.travelMonth ?? null,
          },
          select: MY_REVIEW_SELECT,
        });
      });
      this.logger.log(`Review posted id=${row.id} userId=${customerId}`);
      return toMyReview(row);
    } catch (error) {
      // The unique rules in the database: one live review per trip, one general.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(duplicateReviewMessage(tripId));
      }
      throw error;
    }
  }

  async list(customerId: string, query: PageQueryDto): Promise<MyReviewListDto> {
    const { page, pageSize, skip, take } = resolvePage(query);
    const where = { userId: customerId, deletedAt: null };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
        where,
        select: MY_REVIEW_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { data: rows.map(toMyReview), meta: { page, pageSize, total } };
  }

  async update(customerId: string, id: string, dto: UpdateReviewDto): Promise<MyReviewDto> {
    if (dto.rating === undefined && dto.text === undefined && dto.travelMonth === undefined) {
      throw validationFailed('rating', 'Send at least one field to change');
    }
    const text = dto.text === undefined ? undefined : readText(dto.text);
    await this.assertChangeable(customerId, id);
    const { count } = await this.prisma.review.updateMany({
      where: { id, userId: customerId, deletedAt: null, status: CHANGEABLE },
      data: {
        rating: dto.rating,
        text,
        travelMonth: dto.travelMonth,
        status: 'pending',
        rejectionReason: null,
      },
    });
    if (count === 0) {
      throw new ConflictException(PUBLISHED_LOCKED_MESSAGE);
    }
    this.logger.log(`Review edited id=${id} userId=${customerId}`);
    const row = await this.prisma.review.findUniqueOrThrow({
      where: { id },
      select: MY_REVIEW_SELECT,
    });
    return toMyReview(row);
  }

  async remove(customerId: string, id: string): Promise<void> {
    await this.assertChangeable(customerId, id);
    const { count } = await this.prisma.review.updateMany({
      where: { id, userId: customerId, deletedAt: null, status: CHANGEABLE },
      data: { deletedAt: new Date() },
    });
    if (count === 0) {
      throw new ConflictException(PUBLISHED_LOCKED_MESSAGE);
    }
    this.logger.log(`Review deleted id=${id} userId=${customerId}`);
  }

  /** `404` for someone else's or a missing review; `409` once it is published. */
  private async assertChangeable(customerId: string, id: string): Promise<void> {
    const current = await this.prisma.review.findFirst({
      where: { id, userId: customerId, deletedAt: null },
      select: { status: true },
    });
    if (current === null) {
      throw new NotFoundException(REVIEW_NOT_FOUND_MESSAGE);
    }
    if (!canCustomerChange(current.status)) {
      throw new ConflictException(PUBLISHED_LOCKED_MESSAGE);
    }
  }
}
