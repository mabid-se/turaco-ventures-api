/**
 * Pure rules for the admin trip routes (M3-05). No Nest, no Prisma and no I/O,
 * so the defaults, the slug rule and the list checks are unit tested on their
 * own. The DTOs already checked types and lengths; this file adds the rules
 * that need the whole value (no `custom` category, no repeated city, slugs).
 */

import {
  isReservedSlug,
  isValidSlug,
  RESERVED_SLUG_MESSAGE,
  slugify,
} from '../common/slug/slug.logic.js';
import { selectNextDeparture, type DepartureLike } from '../public/trips/public-trips.logic.js';

export const TRIP_NOT_FOUND_MESSAGE = 'Trip not found';
export const TRIP_SLUG_CONFLICT_MESSAGE = 'This slug is already used by another trip';
export const NO_CHANGES_MESSAGE = 'Send at least one field to change';
export const DESTINATIONS_MESSAGE = 'Choose active destinations';
export const CUSTOM_CATEGORY_MESSAGE = 'A listed trip cannot be custom';
export const REPEATED_CITY_MESSAGE = 'List each departure city once';
export const SLUG_MESSAGE = 'Use lowercase letters, numbers and single hyphens';
export const TITLE_SLUG_MESSAGE = 'Add a slug: this title has no letters or numbers';
export const NOT_THIS_TRIP_MESSAGE = 'This item does not belong to this trip';

/** The same values as the Prisma enums, kept here so this file stays Prisma-free. */
export const TRIP_CATEGORIES = [
  'students',
  'families',
  'honeymoon',
  'friends_and_solo',
  'corporate',
  'visitors_from_abroad',
  'custom',
] as const;
export const TRIP_TYPES = ['scheduled', 'flexible', 'both'] as const;
export type TripCategoryValue = (typeof TRIP_CATEGORIES)[number];
export type TripTypeValue = (typeof TRIP_TYPES)[number];

export type FieldIssue = { field: string; message: string };

type TripFields = {
  title: string;
  categories: TripCategoryValue[];
  type: TripTypeValue;
  durationDays: number;
  departureCities: string[];
  description: string;
  basePrice: number;
  scheduleLabel: string | null;
  bestSeason: string | null;
  cardNote: string | null;
  highlights: string[];
  isPublished: boolean;
  isFeatured: boolean;
  isPricePublic: boolean;
  sortOrder: number;
};

export type TripWriteData = TripFields & { slug: string };

export type TripCreateInput = Partial<Omit<TripFields, 'title' | 'description'>> &
  Pick<TripFields, 'categories' | 'type' | 'durationDays' | 'departureCities' | 'basePrice'> & {
    title: string;
    description: string;
    slug?: string;
    destinationIds: string[];
  };

export type TripUpdateInput = {
  [Key in keyof TripFields]?: TripFields[Key] | null;
} & { slug?: string | null; destinationIds?: string[] | null };

export type CreateResult =
  | { ok: true; data: TripWriteData; destinationIds: string[]; slugGenerated: boolean }
  | { ok: false; issues: FieldIssue[] };

export type UpdateResult =
  | { ok: true; data: Record<string, unknown>; destinationIds?: string[]; fields: string[] }
  | { ok: false; issues: FieldIssue[] }
  | { ok: false; message: string };

/** The PATCH fields in a fixed order, so log lines list them the same way every time. */
const UPDATE_FIELDS = [
  'title',
  'slug',
  'categories',
  'type',
  'durationDays',
  'departureCities',
  'description',
  'basePrice',
  'scheduleLabel',
  'bestSeason',
  'cardNote',
  'highlights',
  'isPublished',
  'isFeatured',
  'isPricePublic',
  'sortOrder',
] as const;

function trimList(values: readonly string[]): string[] {
  return values.map((value) => value.trim());
}

function trimOrNull(value: string | null | undefined): string | null {
  const text = value?.trim() ?? '';
  return text.length === 0 ? null : text;
}

/** The whole-list rules: no `custom` category and no city twice (any case). */
export function findTripListIssues(input: {
  categories?: readonly string[] | null;
  departureCities?: readonly string[] | null;
}): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (input.categories?.includes('custom') === true)
    issues.push({ field: 'categories', message: CUSTOM_CATEGORY_MESSAGE });
  if (input.departureCities !== undefined && input.departureCities !== null) {
    const keys = input.departureCities.map((city) => city.trim().toLowerCase());
    if (new Set(keys).size !== keys.length)
      issues.push({ field: 'departureCities', message: REPEATED_CITY_MESSAGE });
  }
  return issues;
}

/** What is wrong with a typed slug, or `null`. */
function typedSlugIssue(slug: string): FieldIssue | null {
  if (!isValidSlug(slug)) return { field: 'slug', message: SLUG_MESSAGE };
  return isReservedSlug(slug) ? { field: 'slug', message: RESERVED_SLUG_MESSAGE } : null;
}

function readCreateSlug(title: string, slug: string | undefined): string | FieldIssue {
  if (slug !== undefined) return typedSlugIssue(slug) ?? slug;
  const generated = slugify(title);
  return generated.length > 0 ? generated : { field: 'title', message: TITLE_SLUG_MESSAGE };
}

/** A new trip starts hidden, not featured, with its price hidden and no highlights. */
export function buildCreateTripData(input: TripCreateInput): CreateResult {
  const title = input.title.trim();
  const slug = readCreateSlug(title, input.slug);
  const issues = [...(typeof slug === 'string' ? [] : [slug]), ...findTripListIssues(input)];
  if (issues.length > 0 || typeof slug !== 'string') return { ok: false, issues };
  return {
    ok: true,
    slugGenerated: input.slug === undefined,
    destinationIds: input.destinationIds,
    data: {
      title,
      slug,
      categories: input.categories,
      type: input.type,
      durationDays: input.durationDays,
      departureCities: trimList(input.departureCities),
      description: input.description.trim(),
      basePrice: input.basePrice,
      scheduleLabel: trimOrNull(input.scheduleLabel),
      bestSeason: trimOrNull(input.bestSeason),
      cardNote: trimOrNull(input.cardNote),
      highlights: trimList(input.highlights ?? []),
      isPublished: input.isPublished ?? false,
      isFeatured: input.isFeatured ?? false,
      isPricePublic: input.isPricePublic ?? false,
      sortOrder: input.sortOrder ?? 0,
    },
  };
}

function cleanValue(value: unknown): unknown {
  if (typeof value === 'string') return trimOrNull(value);
  if (Array.isArray(value))
    return value.map((item: unknown) => (typeof item === 'string' ? item.trim() : item));
  return value;
}

/**
 * The fields a PATCH really sends (`undefined` means "not sent"; `null` clears).
 * The DTO already refused `null` for fields that cannot be cleared.
 */
export function buildUpdateTripData(input: TripUpdateInput): UpdateResult {
  const data: Record<string, unknown> = {};
  for (const key of UPDATE_FIELDS) {
    if (input[key] !== undefined) data[key] = cleanValue(input[key]);
  }
  const issues = findTripListIssues(input);
  const slugIssue = typeof data.slug === 'string' ? typedSlugIssue(data.slug) : null;
  if (slugIssue !== null) issues.unshift(slugIssue);
  if (issues.length > 0) return { ok: false, issues };
  const fields = Object.keys(data);
  const destinationIds = input.destinationIds ?? undefined;
  if (destinationIds !== undefined) fields.push('destinationIds');
  if (fields.length === 0) return { ok: false, message: NO_CHANGES_MESSAGE };
  return destinationIds === undefined
    ? { ok: true, data, fields }
    : { ok: true, data, destinationIds, fields };
}

/**
 * M3-10: the list row's next departure, the same rule as the public card
 * (earliest `scheduled` one on or after today, full or not, Q1 A), without the price.
 */
export function nextDepartureDate(
  departures: readonly DepartureLike[],
  today: string,
): string | null {
  const next = selectNextDeparture({ isPricePublic: false, defaultPrice: 0, today, departures });
  return next === null ? null : next.startDate;
}
