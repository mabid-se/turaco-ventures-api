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
  if (query.region !== undefined) filters.push({ region: query.region });
  if (query.published !== undefined) filters.push({ isPublished: query.published });
  if (query.featured !== undefined) filters.push({ isFeatured: query.featured });
  const search = searchTerm(query.q);
  if (search !== null) filters.push(search);
  return filters.length === 1 ? filters[0] : { AND: filters };
}
