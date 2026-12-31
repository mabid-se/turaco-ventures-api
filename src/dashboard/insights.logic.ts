import {
  compareLabels,
  countLeads,
  countTeam,
  groupBy,
  pickTop,
  successRate,
  type InsightLead,
  type LeadCounts,
  type TeamCounts,
} from './insights-groups.logic.js';
import { pakistanMonth, periodMonths, type Period } from './insights-period.logic.js';

export { successRate, type InsightLead } from './insights-groups.logic.js';

/**
 * The dashboard insights (M4-08), built from the leads of the period. The
 * service loads the rows already scoped and filtered (no deleted, no invalid
 * leads); this file only counts, groups and picks the highlights.
 */

/** Trips and cities show this many rows, then one `other` row with the rest. */
export const TOP_GROUPS = 10;

/** Every lead source, in the order the dashboard shows them. */
export const INSIGHT_SOURCES = [
  'website',
  'whatsapp',
  'call',
  'walk_in',
  'facebook',
  'instagram',
] as const;

export type InsightPerson = { userId: string; name: string; image: string | null };
export type PersonRow = InsightPerson & TeamCounts;
export type MonthRow = LeadCounts & { month: string };
export type SourceRow = LeadCounts & { source: string };
export type TripRow = LeadCounts & {
  tripId: string | null;
  tripSlug: string | null;
  title: string | null;
  isOther: boolean;
};
export type CityRow = LeadCounts & { city: string | null; isOther: boolean };

export type Highlights = {
  bestMonth: { month: string; confirmed: number } | null;
  topTrip: { tripId: string; tripSlug: string; title: string; confirmed: number } | null;
  topSource: { source: string; confirmed: number } | null;
  topPerson: { userId: string; name: string; confirmed: number } | null;
};

export type Insights = {
  period: Period;
  team: TeamCounts;
  people: PersonRow[];
  byMonth: MonthRow[];
  bySource: SourceRow[];
  byTrip: TripRow[];
  byCity: CityRow[];
  highlights: Highlights;
};

export type InsightsInput = {
  period: Period;
  leads: InsightLead[];
  people: InsightPerson[];
  /** Only callers who see every lead get the person with the most confirmed leads. */
  showTopPerson: boolean;
};

function personRows(leads: InsightLead[], people: InsightPerson[]): PersonRow[] {
  return [...people]
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((person) => ({
      ...person,
      ...countTeam(leads.filter((lead) => lead.assignedToId === person.userId)),
    }));
}

function monthRows(leads: InsightLead[], period: Period): MonthRow[] {
  const groups = groupBy(leads, (lead) => pakistanMonth(lead.createdAt));
  return periodMonths(period).map((month) => ({ month, ...countLeads(groups.get(month) ?? []) }));
}

function sourceRows(leads: InsightLead[]): SourceRow[] {
  const groups = groupBy(leads, (lead) => lead.source);
  return INSIGHT_SOURCES.map((source) => ({ source, ...countLeads(groups.get(source) ?? []) }));
}

type TripKey = { tripId: string | null; tripSlug: string | null };
type Labelled<T> = T & LeadCounts & { label: string | null };

/** Most handled first, then by label A to Z (no label last). */
function byHandled<T>(rows: Array<Labelled<T>>): Array<Labelled<T>> {
  return [...rows].sort(
    (left, right) => right.handled - left.handled || compareLabels(left.label, right.label),
  );
}

function otherCounts(rows: LeadCounts[]): LeadCounts {
  const handled = rows.reduce((sum, row) => sum + row.handled, 0);
  const confirmed = rows.reduce((sum, row) => sum + row.confirmed, 0);
  return { handled, confirmed, successRate: successRate(confirmed, handled) };
}

function tripGroups(leads: InsightLead[]): Array<Labelled<TripKey>> {
  const groups = groupBy(leads, (lead) => lead.tripId ?? '');
  return byHandled(
    [...groups.values()].map((group) => ({
      tripId: group[0].tripId,
      tripSlug: group[0].tripSlug,
      label: group[0].tripTitle,
      ...countLeads(group),
    })),
  );
}

function tripRows(groups: Array<Labelled<TripKey>>): TripRow[] {
  const rows: TripRow[] = groups.slice(0, TOP_GROUPS).map(({ label, ...counts }) => ({
    ...counts,
    title: label,
    isOther: false,
  }));
  const rest = groups.slice(TOP_GROUPS);
  if (rest.length > 0) {
    rows.push({ tripId: null, tripSlug: null, title: null, isOther: true, ...otherCounts(rest) });
  }
  return rows;
}

/** The spelling used most often in a group; ties go A to Z. */
function commonSpelling(group: InsightLead[]): string | null {
  const counts = new Map<string, number>();
  for (const lead of group) {
    const spelling = lead.city?.trim() ?? '';
    counts.set(spelling, (counts.get(spelling) ?? 0) + 1);
  }
  const [best] = [...counts.entries()].sort(
    (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
  );
  return best[0].length === 0 ? null : best[0];
}

function cityRows(leads: InsightLead[]): CityRow[] {
  const groups = groupBy(leads, (lead) => lead.city?.trim().toLowerCase() ?? '');
  const sorted = byHandled(
    [...groups.values()].map((group) => ({ label: commonSpelling(group), ...countLeads(group) })),
  );
  const rows: CityRow[] = sorted.slice(0, TOP_GROUPS).map(({ label, ...counts }) => ({
    city: label,
    isOther: false,
    ...counts,
  }));
  const rest = sorted.slice(TOP_GROUPS);
  if (rest.length > 0) {
    rows.push({ city: null, isOther: true, ...otherCounts(rest) });
  }
  return rows;
}

type HighlightInput = {
  months: MonthRow[];
  trips: Array<Labelled<TripKey>>;
  sources: SourceRow[];
  people: PersonRow[] | null;
};

function highlights(input: HighlightInput): Highlights {
  const month = pickTop(input.months, (row) => row.month);
  const trip = pickTop(
    input.trips.filter((row) => row.tripId !== null),
    (row) => row.label,
  );
  const source = pickTop(input.sources, (row) => row.source);
  const person = input.people === null ? null : pickTop(input.people, (row) => row.name);
  return {
    bestMonth: month && { month: month.month, confirmed: month.confirmed },
    topTrip: trip && {
      tripId: trip.tripId as string,
      tripSlug: trip.tripSlug as string,
      title: trip.label as string,
      confirmed: trip.confirmed,
    },
    topSource: source && { source: source.source, confirmed: source.confirmed },
    topPerson: person && { userId: person.userId, name: person.name, confirmed: person.confirmed },
  };
}

export function buildInsights(input: InsightsInput): Insights {
  const { period, leads } = input;
  const people = personRows(leads, input.people);
  const byMonth = monthRows(leads, period);
  const bySource = sourceRows(leads);
  const trips = tripGroups(leads);
  return {
    period,
    team: countTeam(leads),
    people,
    byMonth,
    bySource,
    byTrip: tripRows(trips),
    byCity: cityRows(leads),
    highlights: highlights({
      months: byMonth,
      trips,
      sources: bySource,
      people: input.showTopPerson ? people : null,
    }),
  };
}
