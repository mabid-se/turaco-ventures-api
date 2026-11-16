export const CHANGE_FIELDS = [
  'name',
  'slug',
  'region',
  'summary',
  'description',
  'seasonMonths',
  'travelTips',
  'latitude',
  'longitude',
  'isFeatured',
  'isPublished',
  'sortOrder',
] as const;

export type DestinationSnapshot = Partial<Record<(typeof CHANGE_FIELDS)[number], unknown>>;

/** Changed field names only, never values; used by the write log. */
export function describeDestinationChange(
  before: DestinationSnapshot,
  after: DestinationSnapshot,
): string[] {
  return CHANGE_FIELDS.filter(
    (field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]),
  );
}
