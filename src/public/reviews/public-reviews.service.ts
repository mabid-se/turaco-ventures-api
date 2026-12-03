import { Injectable } from '@nestjs/common';
import { resolvePage } from '../../common/http/page-query.dto.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { reviewDisplayName } from '../../reviews/reviews.logic.js';
import type {
  ListPublicReviewsQueryDto,
  PublicReviewDto,
  PublicReviewListDto,
} from './dto/public-review.dto.js';

const PUBLIC_REVIEW_SELECT = {
  id: true,
  rating: true,
  text: true,
  travelMonth: true,
  publishedAt: true,
  createdAt: true,
  user: { select: { name: true, city: true } },
  trip: { select: { slug: true, title: true } },
} as const satisfies Prisma.ReviewSelect;

type Row = Prisma.ReviewGetPayload<{ select: typeof PUBLIC_REVIEW_SELECT }>;

function toPublicReview(row: Row): PublicReviewDto {
  return {
    id: row.id,
    rating: row.rating,
    text: row.text,
    travelMonth: row.travelMonth,
    // AC-7: never the email, phone or user id.
    author: { displayName: reviewDisplayName(row.user.name), city: row.user.city },
    trip: row.trip,
    travelledWithUs: false,
    publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
  };
}

/**
 * M5-08: published reviews for the website. A review of a trip that is no
 * longer published is left out, so the list never reveals unpublished content.
 */
@Injectable()
export class PublicReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListPublicReviewsQueryDto): Promise<PublicReviewListDto> {
    const { page, pageSize, skip, take } = resolvePage(query);
    const tripSlug = query.trip?.trim();
    const where: Prisma.ReviewWhereInput = {
      status: 'published',
      deletedAt: null,
      OR: [{ tripId: null }, { trip: { isPublished: true, deletedAt: null } }],
      ...(tripSlug === undefined || tripSlug === ''
        ? {}
        : { trip: { slug: tripSlug, isPublished: true, deletedAt: null } }),
      ...(query.featured === undefined ? {} : { isFeatured: query.featured }),
    };
    const [total, rows, stats] = await this.prisma.$transaction([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
        where,
        select: PUBLIC_REVIEW_SELECT,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.review.aggregate({ where, _avg: { rating: true }, _count: { _all: true } }),
    ]);
    const average = stats._avg.rating;
    const summary =
      tripSlug === undefined || tripSlug === ''
        ? null
        : {
            averageRating: average === null ? null : Math.round(average * 10) / 10,
            count: stats._count._all,
          };
    return { data: rows.map(toPublicReview), meta: { page, pageSize, total }, summary };
  }
}
