import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { resolvePage } from '../common/http/page-query.dto.js';
import { inOrNotIn, readValueFilter } from '../common/listing/list-filter.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AdminReviewDto,
  AdminReviewListDto,
  ListReviewsQueryDto,
  ModerateReviewDto,
} from './dto/admin-review.dto.js';
import { planModeration } from './review-moderation.logic.js';
import { ADMIN_REVIEW_SELECT, toAdminReview } from './review.mapper.js';
import { REVIEW_NOT_FOUND_MESSAGE } from './reviews.logic.js';

/** M5-08: staff list and moderate reviews. */
@Injectable()
export class AdminReviewsService {
  private readonly logger = new Logger(AdminReviewsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListReviewsQueryDto): Promise<AdminReviewListDto> {
    const { page, pageSize, skip, take } = resolvePage(query);
    const status = readValueFilter(query.status, query.statusMode);
    const where: Prisma.ReviewWhereInput = {
      deletedAt: null,
      ...(status === null ? {} : { status: inOrNotIn(status) }),
      ...(query.tripId === undefined ? {} : { tripId: { in: query.tripId } }),
      ...(query.featured === undefined ? {} : { isFeatured: query.featured }),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
        where,
        select: ADMIN_REVIEW_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { data: rows.map(toAdminReview), meta: { page, pageSize, total } };
  }

  async moderate(id: string, dto: ModerateReviewDto, actor: SessionUser): Promise<AdminReviewDto> {
    const current = await this.prisma.review.findFirst({
      where: { id, deletedAt: null },
      select: { status: true, isFeatured: true },
    });
    if (current === null) {
      throw new NotFoundException(REVIEW_NOT_FOUND_MESSAGE);
    }
    const plan = planModeration(current, dto, new Date());
    if (!plan.ok && plan.status === 400) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: [{ field: plan.field ?? 'status', message: plan.message }],
      });
    }
    if (!plan.ok) {
      throw new ConflictException(plan.message);
    }

    // The status condition: two staff changing it at once cannot both win.
    const { count } = await this.prisma.review.updateMany({
      where: { id, deletedAt: null, status: current.status },
      data: { ...plan.data, moderatedById: actor.id },
    });
    if (count === 0) {
      throw new ConflictException('This review was just changed; reload and try again');
    }
    this.logger.log(
      `Review moderated id=${id} status=${plan.data.status ?? current.status} by=${actor.id}`,
    );
    const row = await this.prisma.review.findUniqueOrThrow({
      where: { id },
      select: ADMIN_REVIEW_SELECT,
    });
    return toAdminReview(row);
  }
}
