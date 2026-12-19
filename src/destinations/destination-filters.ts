import { createdByWhere } from '../common/listing/created-by.logic.js';
import {
  FEATURED_STATUS_FLAGS,
  inOrNotIn,
  readValueFilter,
  statusWhere,
} from '../common/listing/list-filter.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ListAdminDestinationsQueryDto } from './dto/list-admin-destinations-query.dto.js';

function searchTerm(q: string | undefined): Prisma.DestinationWhereInput | null {
  const search = q?.trim();
  if (search === undefined || search.length === 0) return null;
  return {
    OR: [
      { name: { contains: search, mode: 'insensitive' } },
      { slug: { contains: search, mode: 'insensitive' } },
      { summary: { contains: search, mode: 'insensitive' } },
    ],
  };
}

export function buildAdminDestinationWhere(
  query: ListAdminDestinationsQueryDto,
): Prisma.DestinationWhereInput {
  const filters: Prisma.DestinationWhereInput[] = [
    { deletedAt: query.archived === true ? { not: null } : null },
  ];
  const region = readValueFilter(query.region, query.regionMode);
  if (region !== null) filters.push({ region: inOrNotIn(region) });
  filters.push(statusWhere(FEATURED_STATUS_FLAGS, query.status, query.statusMode));
  const createdBy = createdByWhere(query.createdBy, query.createdByMode);
  if (createdBy !== null) filters.push(createdBy);
  const search = searchTerm(query.q);
  if (search !== null) filters.push(search);
  return { AND: filters };
}
