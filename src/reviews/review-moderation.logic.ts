import type { ReviewStatusValue } from './reviews.logic.js';

/**
 * M5-08: what one staff change does to a review. Pure: no Nest, no Prisma.
 * The moderator and the change time are added by the service.
 */

export const REJECTION_REASON_MIN = 5;
export const REJECTION_REASON_MAX = 300;
export const FEATURE_NEEDS_PUBLISHED_MESSAGE = 'Only published reviews can be featured';

export type ModerationTarget = 'published' | 'rejected';
export const MODERATION_TARGETS: readonly ModerationTarget[] = ['published', 'rejected'];

export type ModerationBody = {
  status?: ModerationTarget;
  rejectionReason?: string;
  isFeatured?: boolean;
};

export type ModerationData = {
  status?: ModerationTarget;
  publishedAt?: Date | null;
  rejectionReason?: string | null;
  isFeatured?: boolean;
};

export type ModerationPlan =
  | { ok: true; data: ModerationData }
  | { ok: false; status: 400 | 409; message: string; field?: string };

function statusChange(
  target: ModerationTarget,
  reason: string | undefined,
  now: Date,
): ModerationPlan {
  if (target === 'published') {
    return { ok: true, data: { status: 'published', publishedAt: now, rejectionReason: null } };
  }
  const trimmed = reason?.trim() ?? '';
  if (trimmed.length < REJECTION_REASON_MIN || trimmed.length > REJECTION_REASON_MAX) {
    return {
      ok: false,
      status: 400,
      field: 'rejectionReason',
      message: `Give a reason of ${REJECTION_REASON_MIN} to ${REJECTION_REASON_MAX} characters`,
    };
  }
  return {
    ok: true,
    data: { status: 'rejected', rejectionReason: trimmed, isFeatured: false, publishedAt: null },
  };
}

/** AC-2 to AC-4: publish, reject (with a reason) and feature. */
export function planModeration(
  current: { status: ReviewStatusValue; isFeatured: boolean },
  body: ModerationBody,
  now: Date,
): ModerationPlan {
  if (body.status === undefined && body.isFeatured === undefined) {
    return {
      ok: false,
      status: 400,
      field: 'status',
      message: 'Send at least one field to change',
    };
  }
  let data: ModerationData = {};
  if (body.status !== undefined) {
    if (body.status === current.status) {
      return { ok: false, status: 409, message: `This review is already ${current.status}` };
    }
    const change = statusChange(body.status, body.rejectionReason, now);
    if (!change.ok) {
      return change;
    }
    data = change.data;
  }
  if (body.isFeatured !== undefined) {
    const nextStatus = data.status ?? current.status;
    if (body.isFeatured && nextStatus !== 'published') {
      return { ok: false, status: 409, message: FEATURE_NEEDS_PUBLISHED_MESSAGE };
    }
    data = { ...data, isFeatured: body.isFeatured };
  }
  return { ok: true, data };
}
