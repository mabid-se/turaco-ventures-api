import { isReservedSlug, RESERVED_SLUG_MESSAGE } from '../common/slug/slug.logic.js';
import type {
  DestinationFieldIssue,
  DestinationRegionValue,
  DestinationWriteData,
  DestinationWriteInput,
  SeasonMonthValue,
} from './destination.types.js';
import { RICH_TEXT_LIMITS } from '../common/rich-text/rich-text.logic.js';

export const DESTINATION_REGIONS = [
  'gilgit_baltistan',
  'khyber_pakhtunkhwa',
  'azad_kashmir',
  'punjab',
] as const;
export const SEASON_STATES = ['best', 'possible', 'closed'] as const;
export const SEASON_MONTHS_MESSAGE = 'Send exactly twelve months, from January';
export const DESTINATION_SLUG_MESSAGE = 'Use lowercase letters, numbers and single hyphens';
export const DEFAULT_SEASON: SeasonMonthValue[] = Array.from({ length: 12 }, () => 'possible');

// The description holds HTML (spec M7-11): its readable length is checked with the request; here the whole HTML.
const TEXT_LIMITS = {
  name: 100,
  summary: 300,
  description: RICH_TEXT_LIMITS.description.htmlMax,
} as const;
const REQUIRED_FIELDS = ['name', 'region', 'summary', 'description'] as const;
type RequiredField = (typeof REQUIRED_FIELDS)[number];
type RequiredTextField = keyof typeof TEXT_LIMITS;

export type FieldResult<T> = { ok: true; value: T } | { ok: false; issue: DestinationFieldIssue };
export type Coordinates = { latitude: number | null; longitude: number | null };

function coordinatesAreFinite(latitude: number, longitude: number): boolean {
  return Number.isFinite(latitude) && Number.isFinite(longitude);
}

function tooLong(field: string, length: number, limit: number): DestinationFieldIssue | null {
  return length > limit
    ? { field, message: `${field} must be at most ${String(limit)} characters` }
    : null;
}

export function readRequiredText(
  field: RequiredTextField,
  value: string | null | undefined,
): FieldResult<string> {
  const text = value?.trim() ?? '';
  if (text.length === 0) return { ok: false, issue: { field, message: `${field} is required` } };
  const issue = tooLong(field, text.length, TEXT_LIMITS[field]);
  return issue === null ? { ok: true, value: text } : { ok: false, issue };
}

export function readRegion(value: string | null | undefined): FieldResult<DestinationRegionValue> {
  if (!(DESTINATION_REGIONS as readonly (string | null | undefined)[]).includes(value)) {
    return { ok: false, issue: { field: 'region', message: 'Choose a valid region' } };
  }
  return { ok: true, value: value as DestinationRegionValue };
}

export function readSlug(
  value: string | null | undefined,
  valid: (slug: string) => boolean,
): FieldResult<string> {
  if (value === null || value === undefined || !valid(value)) {
    return { ok: false, issue: { field: 'slug', message: DESTINATION_SLUG_MESSAGE } };
  }
  if (isReservedSlug(value)) {
    return { ok: false, issue: { field: 'slug', message: RESERVED_SLUG_MESSAGE } };
  }
  return { ok: true, value };
}

export function readSeasonMonths(
  value: readonly string[] | null | undefined,
): FieldResult<SeasonMonthValue[]> {
  if (
    value === null ||
    value === undefined ||
    value.length !== 12 ||
    value.some((state) => !(SEASON_STATES as readonly string[]).includes(state))
  ) {
    return { ok: false, issue: { field: 'seasonMonths', message: SEASON_MONTHS_MESSAGE } };
  }
  return { ok: true, value: [...value] as SeasonMonthValue[] };
}

export function readTravelTips(value: readonly string[] | null | undefined): FieldResult<string[]> {
  if (value === null || value === undefined) {
    return { ok: false, issue: { field: 'travelTips', message: 'Send a list of travel tips' } };
  }
  if (value.length > 20) {
    return {
      ok: false,
      issue: { field: 'travelTips', message: 'Send no more than 20 travel tips' },
    };
  }
  const tips = value.map((tip) => tip.trim());
  const badIndex = tips.findIndex((tip) => tip.length === 0 || tip.length > 200);
  if (badIndex >= 0) {
    const message =
      tips[badIndex]?.length === 0
        ? 'A travel tip cannot be empty'
        : 'A travel tip must be at most 200 characters';
    return { ok: false, issue: { field: `travelTips.${badIndex}`, message } };
  }
  return { ok: true, value: tips };
}

function readCoordinateValues(
  latitude: number | null,
  longitude: number | null,
): FieldResult<Coordinates> {
  if (latitude === null && longitude === null) return { ok: true, value: { latitude, longitude } };
  if (latitude === null || longitude === null) {
    return {
      ok: false,
      issue: { field: 'coordinates', message: 'Send both latitude and longitude' },
    };
  }
  if (!coordinatesAreFinite(latitude, longitude)) {
    return { ok: false, issue: { field: 'coordinates', message: 'Coordinates must be numbers' } };
  }
  if (latitude < -90 || latitude > 90) {
    return {
      ok: false,
      issue: { field: 'latitude', message: 'latitude must be between -90 and 90' },
    };
  }
  if (longitude < -180 || longitude > 180) {
    return {
      ok: false,
      issue: { field: 'longitude', message: 'longitude must be between -180 and 180' },
    };
  }
  return { ok: true, value: { latitude, longitude } };
}

export function readCoordinates(input: DestinationWriteInput): FieldResult<Coordinates> {
  const hasLatitude = input.latitude !== undefined;
  const hasLongitude = input.longitude !== undefined;
  if (hasLatitude !== hasLongitude) {
    return {
      ok: false,
      issue: { field: 'coordinates', message: 'Send both latitude and longitude' },
    };
  }
  if (!hasLatitude && !hasLongitude)
    return { ok: true, value: { latitude: null, longitude: null } };
  return readCoordinateValues(input.latitude ?? null, input.longitude ?? null);
}

export function readSortOrder(value: number | null | undefined): FieldResult<number> {
  if (
    value === null ||
    value === undefined ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 9999
  ) {
    return {
      ok: false,
      issue: { field: 'sortOrder', message: 'sortOrder must be a whole number from 0 to 9999' },
    };
  }
  return { ok: true, value };
}

export function readBoolean(
  value: boolean | null | undefined,
  field: string,
  fallback: boolean,
): FieldResult<boolean> {
  if (value === undefined) return { ok: true, value: fallback };
  if (typeof value !== 'boolean')
    return { ok: false, issue: { field, message: `${field} must be a boolean` } };
  return { ok: true, value };
}

export function collectValue<T>(
  result: FieldResult<T>,
  fallback: T,
  issues: DestinationFieldIssue[],
): T {
  if (result.ok) return result.value;
  issues.push(result.issue);
  return fallback;
}

export function collectRequired(
  input: DestinationWriteInput,
  issues: DestinationFieldIssue[],
): Partial<Pick<DestinationWriteData, RequiredField>> {
  const data: Partial<Pick<DestinationWriteData, RequiredField>> = {};
  for (const field of REQUIRED_FIELDS) {
    const result =
      field === 'region' ? readRegion(input.region) : readRequiredText(field, input[field]);
    if (result.ok) data[field] = result.value as never;
    else issues.push(result.issue);
  }
  return data;
}
