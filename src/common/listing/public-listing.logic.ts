/**
 * Pure helpers shared by the public list pages (hotels and vehicles). No Nest,
 * no Prisma and no I/O, so the pricing and image rules are fast to test.
 */

export interface ImageLike {
  url: string;
  sortOrder: number;
}

/** A price that is valid between two calendar days; `null` means "open-ended". */
export interface RatePeriod {
  price: number;
  validFrom: string | null;
  validTo: string | null;
}

export interface StartingPriceInput {
  isPricePublic: boolean;
  today: string;
  rates: readonly RatePeriod[];
}

/** Database timestamps come back as UTC dates; the API shows `YYYY-MM-DD`. */
export function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/**
 * "Today" for the business, as `YYYY-MM-DD` in Pakistan time. Rates start and
 * end on Pakistan calendar days, so a UTC evening must not look like tomorrow.
 */
export function toPakistanDateOnly(value: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);

  const year = parts.find((part) => part.type === 'year')?.value ?? '0000';
  const month = parts.find((part) => part.type === 'month')?.value ?? '00';
  const day = parts.find((part) => part.type === 'day')?.value ?? '00';

  return `${year}-${month}-${day}`;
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

/** A rate counts only while "today" sits inside its date range. */
function isActiveOn(rate: RatePeriod, today: string): boolean {
  const started = rate.validFrom === null || rate.validFrom <= today;
  const notEnded = rate.validTo === null || rate.validTo >= today;
  return started && notEnded;
}

/**
 * The "From PKR ..." price on a card: the lowest rate valid today. It is
 * `null` when the business hides prices, and also when no rate is valid today.
 */
export function pickStartingPrice(input: StartingPriceInput): number | null {
  if (!input.isPricePublic) {
    return null;
  }

  let lowest: number | null = null;

  for (const rate of input.rates) {
    if (!isActiveOn(rate, input.today)) {
      continue;
    }

    if (lowest === null || rate.price < lowest) {
      lowest = rate.price;
    }
  }

  return lowest;
}
