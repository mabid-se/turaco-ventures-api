/**
 * Pure helpers for the public trips endpoints. No Nest, no Prisma and no I/O,
 * so the pricing and image rules are fast to test.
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

export interface DeparturePriceInput {
  isPricePublic: boolean;
  defaultPrice: number;
  priceOverride: number | null;
}

export interface StartingPriceInput {
  isPricePublic: boolean;
  defaultPrice: number;
  departureOverrides: readonly (number | null)[];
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

/**
 * A departure shows its own override when it has one, otherwise the trip's
 * default price. When the trip hides its price, every price is null.
 */
export function resolveDeparturePrice(input: DeparturePriceInput): number | null {
  if (!input.isPricePublic) {
    return null;
  }

  return input.priceOverride ?? input.defaultPrice;
}

/** The "From" price on a card: the lowest public price the trip can start at. */
export function calculateStartingPrice(input: StartingPriceInput): number | null {
  if (!input.isPricePublic) {
    return null;
  }

  let lowest = input.defaultPrice;

  for (const override of input.departureOverrides) {
    if (override !== null && override < lowest) {
      lowest = override;
    }
  }

  return lowest;
}

export function buildPaginationMeta(input: PaginationMeta): PaginationMeta {
  return { page: input.page, pageSize: input.pageSize, total: input.total };
}

/** Departure dates are date-only in the API, for example `2027-03-15`. */
export function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}
