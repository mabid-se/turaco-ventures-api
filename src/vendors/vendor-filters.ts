import { readTextFilter, readValueFilter } from '../common/listing/list-filter.logic.js';
import { phoneSearchDigits } from '../common/phone/phone.logic.js';
import type { Prisma, VendorType } from '../generated/prisma/client.js';
import type { ListVendorsQueryDto } from './dto/list-vendors-query.dto.js';
import { parseVendorCodeSearch } from './vendors.logic.js';

/**
 * Prisma `where` for the vendor list. Kept out of the service so each filter is
 * one small function and the service stays inside its size limit.
 */

const CASE_INSENSITIVE = 'insensitive' as const;

function contains(value: string): { contains: string; mode: typeof CASE_INSENSITIVE } {
  return { contains: value, mode: CASE_INSENSITIVE };
}

function trimmed(value: string | undefined): string | null {
  const text = value?.trim();
  return text === undefined || text.length === 0 ? null : text;
}

function typeTerm(query: ListVendorsQueryDto): Prisma.VendorWhereInput | null {
  const filter = readValueFilter(query.type, query.typeMode);
  if (filter === null) {
    return null;
  }
  const hasAny: Prisma.VendorWhereInput = { types: { hasSome: filter.values as VendorType[] } };
  return filter.exclude ? { NOT: hasAny } : hasAny;
}

/**
 * Each typed city matches any part of the city name (owner, Q1 C), so `sk`
 * also finds a misspelt "Skrdo". Exclude keeps vendors with no city.
 */
function cityTerm(query: ListVendorsQueryDto): Prisma.VendorWhereInput | null {
  const filter = readTextFilter(query.city, query.cityMode);
  if (filter === null) {
    return null;
  }
  const matchesAny: Prisma.VendorWhereInput = {
    OR: filter.values.map((city) => ({ city: contains(city) })),
  };
  return filter.exclude ? { OR: [{ city: null }, { NOT: matchesAny }] } : matchesAny;
}

/**
 * `q` searches the vendor code (exact), any part of the name, and the digits of
 * either phone. Removing the same characters leads search removes means one
 * phone number finds every vendor that shares it.
 */
function searchTerm(value: string | undefined): Prisma.VendorWhereInput | null {
  const search = trimmed(value);
  if (search === null) {
    return null;
  }

  const anyOf: Prisma.VendorWhereInput[] = [{ name: contains(search) }];

  const codeNumber = parseVendorCodeSearch(search);
  if (codeNumber !== null) {
    anyOf.push({ codeNumber });
  }

  const digits = phoneSearchDigits(search);
  if (digits !== null) {
    anyOf.push({ phone: { contains: digits } }, { secondaryPhone: { contains: digits } });
  }

  return { OR: anyOf };
}

/** Archived rows are hidden unless `archived=true` asks for them. */
export function buildVendorListWhere(query: ListVendorsQueryDto): Prisma.VendorWhereInput {
  const archiveFilter: Prisma.VendorWhereInput =
    query.archived === true ? { deletedAt: { not: null } } : { deletedAt: null };

  const candidates: Array<Prisma.VendorWhereInput | null> = [
    typeTerm(query),
    cityTerm(query),
    searchTerm(query.q),
  ];
  const filters = candidates.filter(
    (candidate): candidate is Prisma.VendorWhereInput => candidate !== null,
  );

  return filters.length === 0 ? archiveFilter : { AND: [archiveFilter, ...filters] };
}
