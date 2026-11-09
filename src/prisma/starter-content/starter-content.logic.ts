/**
 * Pure helpers for the M1-06 starter content seed. No Prisma and no I/O, so the
 * date and image rules can be unit tested without a database.
 */

/** Moves a `YYYY-MM-DD` calendar day forward or back without a time zone shift. */
export function addDaysToDateOnly(dateOnly: string, days: number): string {
  const date = new Date(`${dateOnly}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export interface RateWindow {
  readonly validFrom: string;
  readonly validTo: string;
}

/** Rates stay valid around the seed run so "From PKR ..." works on any day. */
export function buildRateWindow(today: string): RateWindow {
  return {
    validFrom: addDaysToDateOnly(today, -30),
    validTo: addDaysToDateOnly(today, 365),
  };
}

export interface PlaceholderImage {
  readonly key: string;
  readonly url: string;
  readonly sortOrder: number;
  readonly caption: string | null;
}

/** Temporary media: deterministic placeholder URLs that can be swapped later. */
export function buildPlaceholderImageUrl(seedKey: string, index = 1): string {
  return `https://picsum.photos/seed/${seedKey}-${index}/1200/800`;
}

export function buildPlaceholderImages(
  seedKey: string,
  count: number,
  label?: string,
): PlaceholderImage[] {
  return Array.from({ length: count }, (_, position) => {
    const index = position + 1;
    return {
      key: `${seedKey}-${index}`,
      url: buildPlaceholderImageUrl(seedKey, index),
      sortOrder: index,
      caption: label === undefined ? null : `${label} photo ${index}`,
    };
  });
}

export type SeedSeasonMonthState = 'best' | 'possible' | 'closed';

/** Twelve month states from January; every month not named is `possible`. */
export function buildSeasonMonths(bestMonths: readonly number[]): SeedSeasonMonthState[] {
  return Array.from({ length: 12 }, (_, index) =>
    bestMonths.includes(index + 1) ? 'best' : 'possible',
  );
}

/** Carousel-ready means at least three slides and no more than six. */
export function isValidStarterImageCount(count: number): boolean {
  return count >= 3 && count <= 6;
}
