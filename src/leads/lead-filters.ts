import { phoneSearchDigits } from '../common/phone/phone.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ListLeadsQueryDto } from './dto/list-leads-query.dto.js';
import { pakistanDayRange, type AssigneeFilter, type LeadScope } from './leads.logic.js';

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

function assigneeTerm(filter: AssigneeFilter, actorId: string): Prisma.LeadWhereInput | null {
  switch (filter.kind) {
    case 'me':
      return { assignedToId: actorId };
    case 'none':
      return { assignedToId: null };
    case 'user':
      return { assignedToId: filter.userId };
    default:
      return null;
  }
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
  actorId: string;
  assignee: AssigneeFilter;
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
    input.query.status === undefined ? null : { status: { in: input.query.status } },
    input.query.source === undefined ? null : { source: input.query.source },
    input.query.requestType === undefined ? null : { requestType: input.query.requestType },
    assigneeTerm(input.assignee, input.actorId),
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
