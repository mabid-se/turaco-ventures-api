import type { Prisma } from '../generated/prisma/client.js';
import type { AdminReviewDto } from './dto/admin-review.dto.js';
import type { MyReviewDto } from './dto/my-review.dto.js';

export const MY_REVIEW_SELECT = {
  id: true,
  rating: true,
  text: true,
  travelMonth: true,
  status: true,
  rejectionReason: true,
  createdAt: true,
  publishedAt: true,
  trip: { select: { id: true, slug: true, title: true } },
} as const satisfies Prisma.ReviewSelect;

export type MyReviewRow = Prisma.ReviewGetPayload<{ select: typeof MY_REVIEW_SELECT }>;

export function toMyReview(row: MyReviewRow): MyReviewDto {
  return {
    id: row.id,
    rating: row.rating,
    text: row.text,
    travelMonth: row.travelMonth,
    trip: row.trip,
    status: row.status,
    rejectionReason: row.rejectionReason,
    // Q2 A: trip runs arrive in M6; until then nobody has the badge.
    travelledWithUs: false,
    createdAt: row.createdAt.toISOString(),
    publishedAt: row.publishedAt === null ? null : row.publishedAt.toISOString(),
  };
}

export const ADMIN_REVIEW_SELECT = {
  ...MY_REVIEW_SELECT,
  isFeatured: true,
  user: { select: { id: true, name: true, email: true, image: true } },
  moderatedBy: { select: { id: true, name: true, image: true } },
} as const satisfies Prisma.ReviewSelect;

export type AdminReviewRow = Prisma.ReviewGetPayload<{ select: typeof ADMIN_REVIEW_SELECT }>;

export function toAdminReview(row: AdminReviewRow): AdminReviewDto {
  return {
    ...toMyReview(row),
    isFeatured: row.isFeatured,
    customer: row.user,
    moderatedBy: row.moderatedBy,
  };
}
