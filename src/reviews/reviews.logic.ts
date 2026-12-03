/**
 * M5-07 and M5-08: review rules. Pure: no Nest, no Prisma.
 */

export type ReviewStatusValue = 'pending' | 'published' | 'rejected';
export type FieldIssue = { field: string; message: string };

export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const TEXT_MIN = 20;
export const TEXT_MAX = 1000;
/** AC-8: reviews one customer may post in 24 hours. */
export const DAILY_REVIEW_LIMIT = 5;
export const TRAVEL_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const REVIEW_NOT_FOUND_MESSAGE = 'Review not found';
export const TRIP_NOT_FOUND_MESSAGE = 'Trip not found';
export const TRIP_REVIEWED_MESSAGE = 'You have already reviewed this trip';
export const GENERAL_REVIEWED_MESSAGE = 'You have already posted a general review';
export const PUBLISHED_LOCKED_MESSAGE = 'Published reviews cannot be changed';

/** AC-1: the trimmed text, or the field error. */
export function checkReviewText(
  value: string,
): { ok: true; text: string } | { ok: false; issue: FieldIssue } {
  const text = value.trim();
  if (text.length < TEXT_MIN || text.length > TEXT_MAX) {
    return { ok: false, issue: { field: 'text', message: 'Write 20 to 1,000 characters' } };
  }
  return { ok: true, text };
}

/** Q1 A: a customer may edit or delete a review until it is published. */
export function canCustomerChange(status: ReviewStatusValue): boolean {
  return status !== 'published';
}

/** The `409` message for a second review of the same trip, or a second general one. */
export function duplicateReviewMessage(tripId: string | null): string {
  return tripId === null ? GENERAL_REVIEWED_MESSAGE : TRIP_REVIEWED_MESSAGE;
}

/** M5-08 AC-7: "Ayesha K." from "Ayesha Khan"; the first name alone when there is one word. */
export function reviewDisplayName(fullName: string): string {
  const words = fullName
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) {
    return 'Guest';
  }
  if (words.length === 1) {
    return words[0];
  }
  const last = words[words.length - 1];
  return `${words[0]} ${last.charAt(0).toUpperCase()}.`;
}
