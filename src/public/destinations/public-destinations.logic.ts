/**
 * Pure helpers for the public destinations endpoints. No Nest, no Prisma and
 * no I/O, so the rules are fast to test.
 */

export interface ImageLike {
  url: string;
  sortOrder: number;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
}

export type SeasonMonthState = 'best' | 'possible' | 'closed';

const SEASON_MONTH_COUNT = 12;

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * A destination always carries twelve month states from January. A stored list
 * with the wrong length is treated as "all possible" so the page never breaks.
 */
export function normalizeSeasonMonths(values: readonly SeasonMonthState[]): SeasonMonthState[] {
  if (values.length === SEASON_MONTH_COUNT) {
    return [...values];
  }

  return Array.from({ length: SEASON_MONTH_COUNT }, () => 'possible' as const);
}

function groupMonthRuns(indexes: readonly number[]): Array<[number, number]> {
  const runs: Array<[number, number]> = [];

  for (const index of indexes) {
    const last = runs[runs.length - 1];

    if (last !== undefined && index === last[1] + 1) {
      last[1] = index;
    } else {
      runs.push([index, index]);
    }
  }

  return runs;
}

function formatMonthRun([start, end]: [number, number]): string {
  return start === end ? MONTH_LABELS[start] : `${MONTH_LABELS[start]}–${MONTH_LABELS[end]}`;
}

/**
 * The public `bestSeason` text, built from the `best` months, for example
 * `May–Sep`. A season that crosses the new year reads `Nov–Feb`; no best month
 * gives `null`.
 */
export function deriveBestSeason(values: readonly SeasonMonthState[]): string | null {
  const months = normalizeSeasonMonths(values);
  const bestIndexes = months.flatMap((state, index) => (state === 'best' ? [index] : []));

  if (bestIndexes.length === 0) {
    return null;
  }

  const runs = groupMonthRuns(bestIndexes);
  const first = runs[0];
  const last = runs[runs.length - 1];

  if (runs.length > 1 && first[0] === 0 && last[1] === SEASON_MONTH_COUNT - 1) {
    runs.shift();
    runs.pop();
    runs.unshift([last[0], first[1]]);
  }

  return runs.map(formatMonthRun).join(', ');
}

/** The card image is the image with the lowest sort order; ties keep the first. */
export function pickCoverImageUrl(images: readonly ImageLike[]): string | null {
  if (images.length === 0) {
    return null;
  }

  let cover = images[0];

  for (const image of images) {
    if (image.sortOrder < cover.sortOrder) {
      cover = image;
    }
  }

  return cover.url;
}

export function buildPaginationMeta(input: PaginationMeta): PaginationMeta {
  return { page: input.page, pageSize: input.pageSize, total: input.total };
}
