/** Pure create and update builders for destination content. */

import { isValidSlug, slugify } from '../common/slug/slug.logic.js';
import { deriveBestSeason } from '../public/destinations/public-destinations.logic.js';
import {
  collectRequired,
  collectValue,
  DEFAULT_SEASON,
  readBoolean,
  readCoordinates,
  readRegion,
  readRequiredText,
  readSeasonMonths,
  readSlug,
  readSortOrder,
  readTravelTips,
} from './destination-validation.logic.js';
import type {
  DestinationFieldIssue,
  DestinationUpdateData,
  DestinationWriteData,
  DestinationWriteInput,
  DestinationWriteResult,
} from './destination.types.js';

export type {
  DestinationFieldIssue,
  DestinationRegionValue,
  DestinationUpdateData,
  DestinationWriteData,
  DestinationWriteInput,
  DestinationWriteResult,
  SeasonMonthValue,
} from './destination.types.js';

export const DESTINATION_NOT_FOUND_MESSAGE = 'Destination not found';
export const DESTINATION_SLUG_CONFLICT_MESSAGE = 'This slug is already used by another destination';
export const DESTINATION_NO_CHANGES_MESSAGE = 'Send at least one field to change';

type FieldResult<T> = { ok: true; value: T } | { ok: false; issue: DestinationFieldIssue };

function readCreateSlug(
  name: string | undefined,
  slug: string | null | undefined,
): FieldResult<string> {
  if (slug !== undefined) return readSlug(slug, isValidSlug);
  const generated = name === undefined ? '' : slugify(name);
  return generated.length > 0
    ? { ok: true, value: generated }
    : {
        ok: false,
        issue: { field: 'name', message: 'Add a slug: this name has no letters or numbers' },
      };
}

function collectCreateOptions(input: DestinationWriteInput, issues: DestinationFieldIssue[]) {
  const seasonMonths = collectValue(
    input.seasonMonths === undefined
      ? { ok: true, value: DEFAULT_SEASON }
      : readSeasonMonths(input.seasonMonths),
    DEFAULT_SEASON,
    issues,
  );
  return {
    seasonMonths,
    bestSeason: deriveBestSeason(seasonMonths),
    travelTips: collectValue(
      input.travelTips === undefined ? { ok: true, value: [] } : readTravelTips(input.travelTips),
      [],
      issues,
    ),
    ...collectValue(readCoordinates(input), { latitude: null, longitude: null }, issues),
    isFeatured: collectValue(readBoolean(input.isFeatured, 'isFeatured', false), false, issues),
    isPublished: collectValue(readBoolean(input.isPublished, 'isPublished', false), false, issues),
    sortOrder: collectValue(
      input.sortOrder === undefined ? { ok: true, value: 0 } : readSortOrder(input.sortOrder),
      0,
      issues,
    ),
  };
}

export function buildCreateDestinationData(
  input: DestinationWriteInput,
): DestinationWriteResult<DestinationWriteData> {
  const issues: DestinationFieldIssue[] = [];
  const required = collectRequired(input, issues);
  const slug = collectValue(readCreateSlug(required.name, input.slug), '', issues);
  const options = collectCreateOptions(input, issues);
  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    data: {
      name: required.name!,
      slug,
      region: required.region!,
      summary: required.summary!,
      description: required.description!,
      ...options,
    },
  };
}

function assignResult<K extends keyof DestinationUpdateData>(
  data: DestinationUpdateData,
  field: K,
  result: FieldResult<DestinationUpdateData[K]>,
  issues: DestinationFieldIssue[],
): void {
  if (result.ok) data[field] = result.value;
  else issues.push(result.issue);
}

function applyTextUpdates(
  input: DestinationWriteInput,
  data: DestinationUpdateData,
  issues: DestinationFieldIssue[],
): void {
  for (const field of ['name', 'summary', 'description'] as const) {
    if (input[field] !== undefined)
      assignResult(data, field, readRequiredText(field, input[field]), issues);
  }
}

function applySeasonUpdate(
  input: DestinationWriteInput,
  data: DestinationUpdateData,
  issues: DestinationFieldIssue[],
): void {
  if (input.seasonMonths === undefined) return;
  const result = readSeasonMonths(input.seasonMonths);
  if (!result.ok) {
    issues.push(result.issue);
    return;
  }
  data.seasonMonths = result.value;
  data.bestSeason = deriveBestSeason(result.value);
}

function applyCoordinatesUpdate(
  input: DestinationWriteInput,
  data: DestinationUpdateData,
  issues: DestinationFieldIssue[],
): void {
  if (input.latitude === undefined && input.longitude === undefined) return;
  const result = readCoordinates(input);
  if (!result.ok) {
    issues.push(result.issue);
    return;
  }
  data.latitude = result.value.latitude;
  data.longitude = result.value.longitude;
}

function applyBooleanUpdate(
  value: boolean | null | undefined,
  field: 'isFeatured' | 'isPublished',
  data: DestinationUpdateData,
  issues: DestinationFieldIssue[],
): void {
  if (value === undefined) return;
  assignResult(data, field, readBoolean(value, field, false), issues);
}

export function buildUpdateDestinationData(
  input: DestinationWriteInput,
): DestinationWriteResult<DestinationUpdateData> {
  const issues: DestinationFieldIssue[] = [];
  const data: DestinationUpdateData = {};
  applyTextUpdates(input, data, issues);
  if (input.region !== undefined) assignResult(data, 'region', readRegion(input.region), issues);
  if (input.slug !== undefined)
    assignResult(data, 'slug', readSlug(input.slug, isValidSlug), issues);
  applySeasonUpdate(input, data, issues);
  if (input.travelTips !== undefined)
    assignResult(data, 'travelTips', readTravelTips(input.travelTips), issues);
  applyCoordinatesUpdate(input, data, issues);
  applyBooleanUpdate(input.isFeatured, 'isFeatured', data, issues);
  applyBooleanUpdate(input.isPublished, 'isPublished', data, issues);
  if (input.sortOrder !== undefined)
    assignResult(data, 'sortOrder', readSortOrder(input.sortOrder), issues);
  if (issues.length > 0) return { ok: false, issues };
  if (Object.keys(data).length === 0) {
    return { ok: false, issues: [{ field: 'body', message: DESTINATION_NO_CHANGES_MESSAGE }] };
  }
  return { ok: true, data };
}
