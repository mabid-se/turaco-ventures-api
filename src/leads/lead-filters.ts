import { phoneSearchDigits } from '../common/phone/phone.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ListLeadsQueryDto } from './dto/list-leads-query.dto.js';
import type { AssigneeSelection, FilterMode, LeadSort, ValueSelection } from './lead-list.logic.js';
import { leadNumberSearchText } from './lead-number.logic.js';
import { pakistanDayRange, type LeadScope } from './leads.logic.js';

/**
 * Prisma `where` for the inbox list. Kept out of the service so each filter is
 * one small function and the service stays within its size limit.
 */

const CASE_INSENSITIVE = 'insensitive' as const;

type ContainsFilter = { contains: string; mode: typeof CASE_INSENSITIVE };

function contains(value: string): ContainsFilter {
  return { contains: value, mode: CASE_INSENSITIVE };
}

function searchTerm(query: ListLeadsQueryDto): Prisma.LeadWhereInput | null {
  const search = query.q?.trim();
  if (search === undefined || search.length === 0) {
    return null;
  }

  const anyOf: Prisma.LeadWhereInput[] = [{ name: contains(search) }, { email: contains(search) }];
  const digits = phoneSearchDigits(search);
  if (digits !== null) {
    anyOf.push({ phone: { contains: digits } });
  }
  const leadNumber = leadNumberSearchText(search);
  if (leadNumber !== null) {
    anyOf.push({ leadNumber: contains(leadNumber) });
  }

  return { OR: anyOf };
}

/** Where the customer wants to go: linked destination, trip, hotel or typed text. */
function destinationTerm(value: string): Prisma.LeadWhereInput {
  const name = contains(value);
  return {
    OR: [
      { destination: { name } },
      { trip: { destinations: { some: { destination: { name } } } } },
      { items: { some: { deletedAt: null, hotel: { destination: { name } } } } },
      { destinationText: contains(value) },
    ],
  };
}

/** One list filter: any of the values (`include`) or none of them (`exclude`). */
function valuesTerm<T extends string>(
  field: 'status' | 'source' | 'requestType',
  values: T[] | undefined,
  mode: FilterMode | undefined,
): Prisma.LeadWhereInput | null {
  if (values === undefined || values.length === 0) {
    return null;
  }
  const condition = mode === 'exclude' ? { notIn: values } : { in: values };
  return { [field]: condition } as Prisma.LeadWhereInput;
}

type NullableField = 'assignedToId' | 'tripId' | 'city';

/**
 * A filter on a nullable column (assignee, trip, city). SQL's `NOT IN` never
 * matches NULL, so the empty rows are named explicitly: excluding a value keeps
 * them, and only `none` removes them.
 */
function nullableTerm(
  field: NullableField,
  selection: ValueSelection | null,
  mode: FilterMode | undefined,
): Prisma.LeadWhereInput | null {
  if (selection === null) {
    return null;
  }
  const { values, none } = selection;
  const parts: Prisma.LeadWhereInput[] = [];

  if (mode === 'exclude') {
    if (none) {
      parts.push({ [field]: { not: null } });
    }
    if (values.length > 0) {
      parts.push({ OR: [{ [field]: null }, { [field]: { notIn: values } }] });
    }
    return { AND: parts };
  }

  // An empty value list still filters: a city or trip nobody has matches nothing.
  parts.push({ [field]: { in: values } });
  if (none) {
    parts.push({ [field]: null });
  }
  return { OR: parts };
}

function assigneeTerm(
  selection: AssigneeSelection | null,
  mode: FilterMode | undefined,
): Prisma.LeadWhereInput | null {
  const values = selection === null ? null : { values: selection.userIds, none: selection.none };
  return nullableTerm('assignedToId', values, mode);
}

/** Received dates compare against the UTC bounds of the Pakistan day. */
function createdTerm(query: ListLeadsQueryDto): Prisma.LeadWhereInput | null {
  const filter: Prisma.DateTimeFilter = {};
  if (query.createdFrom !== undefined) {
    filter.gte = pakistanDayRange(query.createdFrom).startUtc;
  }
  if (query.createdTo !== undefined) {
    filter.lte = pakistanDayRange(query.createdTo).endUtc;
  }

  return query.createdFrom === undefined && query.createdTo === undefined
    ? null
    : { createdAt: filter };
}

/** `travel_start_date` is date-only, so both ends are plain UTC midnights. */
function travelTerm(query: ListLeadsQueryDto): Prisma.LeadWhereInput | null {
  const filter: Prisma.DateTimeFilter = {};
  if (query.travelFrom !== undefined) {
    filter.gte = new Date(`${query.travelFrom}T00:00:00.000Z`);
  }
  if (query.travelTo !== undefined) {
    filter.lte = new Date(`${query.travelTo}T00:00:00.000Z`);
  }

  return query.travelFrom === undefined && query.travelTo === undefined
    ? null
    : { travelStartDate: filter };
}

function cityTerm(value: string | undefined): Prisma.LeadWhereInput | null {
  const city = value?.trim();
  return city === undefined || city.length === 0 ? null : { city: contains(city) };
}

function destinationFilter(value: string | undefined): Prisma.LeadWhereInput | null {
  const destination = value?.trim();
  return destination === undefined || destination.length === 0
    ? null
    : destinationTerm(destination);
}

export type LeadListWhereInput = {
  query: ListLeadsQueryDto;
  assignee: AssigneeSelection | null;
  /** M4-14: from `trip`. */
  trip?: ValueSelection | null;
  /** M4-14: the stored spellings that `cityIs` matches. */
  cityIs?: ValueSelection | null;
  scope: LeadScope;
};

/**
 * The caller's lead scope as a `where` fragment: `{}` for "every lead", or the
 * caller's own id. Detail, update and note queries spread it in, so a lead
 * outside the scope is simply "not found".
 */
export function leadScopeWhere(scope: LeadScope): Prisma.LeadWhereInput {
  return scope.kind === 'assigned' ? { assignedToId: scope.userId } : {};
}

/** Every filter combines with AND; soft-deleted leads never appear. */
export function buildLeadListWhere(input: LeadListWhereInput): Prisma.LeadWhereInput {
  const candidates: Array<Prisma.LeadWhereInput | null> = [
    leadScopeWhere(input.scope),
    valuesTerm('status', input.query.status, input.query.statusMode),
    valuesTerm('source', input.query.source, input.query.sourceMode),
    valuesTerm('requestType', input.query.requestType, input.query.requestTypeMode),
    assigneeTerm(input.assignee, input.query.assigneeMode),
    nullableTerm('tripId', input.trip ?? null, input.query.tripMode),
    nullableTerm('city', input.cityIs ?? null, input.query.cityIsMode),
    searchTerm(input.query),
    cityTerm(input.query.city),
    destinationFilter(input.query.destination),
    createdTerm(input.query),
    travelTerm(input.query),
  ];

  const filters = candidates.filter(
    (candidate): candidate is Prisma.LeadWhereInput => candidate !== null,
  );

  if (filters.length === 0) {
    return { deletedAt: null };
  }

  return { deletedAt: null, AND: filters };
}

/** Ties (and the default) go newest received first, then by id, so pages never overlap. */
export function buildLeadOrderBy(sort: LeadSort): Prisma.LeadOrderByWithRelationInput[] {
  const newestFirst: Prisma.LeadOrderByWithRelationInput[] = [
    { createdAt: 'desc' },
    { id: 'desc' },
  ];
  switch (sort.field) {
    case 'name':
      return [{ name: sort.order }, ...newestFirst];
    case 'travel_dates':
      // Leads without travel dates come last in both orders.
      return [
        { travelStartDate: { sort: sort.order, nulls: 'last' } },
        { travelEndDate: { sort: sort.order, nulls: 'last' } },
        ...newestFirst,
      ];
    default:
      return [{ createdAt: sort.order }, { id: sort.order }];
  }
}
