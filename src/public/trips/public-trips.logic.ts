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

export interface SavingsInput {
  isPricePublic: boolean;
  defaultPrice: number;
  startingPrice: number | null;
}

export interface DestinationLinkLike<Region extends string = string> {
  destination: {
    name: string;
    slug: string;
    region: Region;
    sortOrder: number;
    isPublished: boolean;
    deletedAt: Date | null;
  };
}

export interface DepartureLike {
  startDate: Date;
  status: string;
  priceOverride: number | null;
}

export interface NextDepartureInput {
  isPricePublic: boolean;
  defaultPrice: number;
  today: string;
  departures: readonly DepartureLike[];
}

export interface NextDeparture {
  startDate: string;
  price: number | null;
}

export type TripTypeValue = 'scheduled' | 'flexible' | 'both';

export interface TripSortLike {
  sortOrder: number;
  title: string;
  departures: readonly DepartureLike[];
}

/**
 * A `scheduled` or `flexible` filter also keeps `both` trips: those can run
 * either way, so hiding them from a scheduled search would lose valid trips.
 */
export function expandTripTypeFilter(type: TripTypeValue | undefined): TripTypeValue[] | undefined {
  if (type === undefined) {
    return undefined;
  }

  return type === 'both' ? ['both'] : [type, 'both'];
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

/**
 * The card's main destination: the first linked destination that is public,
 * ordered by the destination's own sort order and then its name.
 */
export function selectPrimaryDestination<Region extends string>(
  links: readonly DestinationLinkLike<Region>[],
): { name: string; slug: string; region: Region } | null {
  let best: DestinationLinkLike<Region>['destination'] | null = null;

  for (const link of links) {
    const destination = link.destination;

    if (!destination.isPublished || destination.deletedAt !== null) {
      continue;
    }

    if (best === null || comesFirst(destination, best)) {
      best = destination;
    }
  }

  if (best === null) {
    return null;
  }

  return { name: best.name, slug: best.slug, region: best.region };
}

function comesFirst(
  candidate: DestinationLinkLike['destination'],
  current: DestinationLinkLike['destination'],
): boolean {
  if (candidate.sortOrder !== current.sortOrder) {
    return candidate.sortOrder < current.sortOrder;
  }

  return candidate.name.localeCompare(current.name) < 0;
}

/**
 * The card's next bookable departure: the earliest `scheduled` departure on or
 * after today (a Pakistan calendar day), with its public price or `null`.
 */
export function selectNextDeparture(input: NextDepartureInput): NextDeparture | null {
  let earliest: DepartureLike | null = null;

  for (const departure of input.departures) {
    if (departure.status !== 'scheduled' || toDateOnly(departure.startDate) < input.today) {
      continue;
    }

    if (earliest === null || departure.startDate < earliest.startDate) {
      earliest = departure;
    }
  }

  if (earliest === null) {
    return null;
  }

  return {
    startDate: toDateOnly(earliest.startDate),
    price: resolveDeparturePrice({
      isPricePublic: input.isPricePublic,
      defaultPrice: input.defaultPrice,
      priceOverride: earliest.priceOverride,
    }),
  };
}

/** A display-only "you save" amount; hidden whenever the price is hidden. */
export function calculateSavings(input: SavingsInput): number | null {
  if (
    !input.isPricePublic ||
    input.startingPrice === null ||
    input.startingPrice >= input.defaultPrice
  ) {
    return null;
  }

  return input.defaultPrice - input.startingPrice;
}

export function buildPaginationMeta(input: PaginationMeta): PaginationMeta {
  return { page: input.page, pageSize: input.pageSize, total: input.total };
}

function nextDepartureTime(departures: readonly DepartureLike[], today: string): Date | null {
  let earliest: Date | null = null;

  for (const departure of departures) {
    if (departure.status !== 'scheduled' || toDateOnly(departure.startDate) < today) {
      continue;
    }

    if (earliest === null || departure.startDate < earliest) {
      earliest = departure.startDate;
    }
  }

  return earliest;
}

function compareTripsForNextDeparture(a: TripSortLike, b: TripSortLike, today: string): number {
  const aTime = nextDepartureTime(a.departures, today);
  const bTime = nextDepartureTime(b.departures, today);

  if (aTime === null && bTime !== null) {
    return 1;
  }
  if (aTime !== null && bTime === null) {
    return -1;
  }
  if (aTime !== null && bTime !== null && aTime.getTime() !== bTime.getTime()) {
    return aTime < bTime ? -1 : 1;
  }
  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }

  return a.title.localeCompare(b.title);
}

/**
 * The `sort=next_departure` order: trips with a future scheduled departure
 * first, earliest first, then the rest by sort order and title.
 */
export function sortTripsForNextDeparture<T extends TripSortLike>(
  rows: readonly T[],
  today: string,
): T[] {
  return [...rows].sort((a, b) => compareTripsForNextDeparture(a, b, today));
}

/** Departure dates are date-only in the API, for example `2027-03-15`. */
export function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}
