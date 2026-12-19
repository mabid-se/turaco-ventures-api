import { CREATOR_SELECT } from '../common/listing/content-creator.select.js';
import type { Prisma } from '../generated/prisma/client.js';
import { deriveBestSeason } from '../public/destinations/public-destinations.logic.js';
import type {
  AdminAttractionDto,
  AdminDestinationDetailDto,
  AdminDestinationImageDto,
  AdminDestinationListItemDto,
} from './dto/destination-response.dto.js';

const ACTIVE_IMAGES = {
  where: { deletedAt: null },
  orderBy: [{ sortOrder: 'asc' as const }, { id: 'asc' as const }],
};
const ACTIVE_ATTRACTIONS = {
  where: { deletedAt: null },
  orderBy: [{ sortOrder: 'asc' as const }, { id: 'asc' as const }],
};

export const DESTINATION_LIST_SELECT = {
  id: true,
  name: true,
  slug: true,
  region: true,
  summary: true,
  seasonMonths: true,
  isPublished: true,
  isFeatured: true,
  sortOrder: true,
  deletedAt: true,
  updatedAt: true,
  createdBy: CREATOR_SELECT,
  images: { ...ACTIVE_IMAGES, take: 1, select: { url: true } },
} satisfies Prisma.DestinationSelect;

export const DESTINATION_DETAIL_SELECT = {
  id: true,
  name: true,
  slug: true,
  region: true,
  summary: true,
  description: true,
  seasonMonths: true,
  travelTips: true,
  latitude: true,
  longitude: true,
  isFeatured: true,
  isPublished: true,
  sortOrder: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
  createdBy: CREATOR_SELECT,
  images: { ...ACTIVE_IMAGES, select: { id: true, url: true, caption: true, sortOrder: true } },
  attractions: {
    ...ACTIVE_ATTRACTIONS,
    select: { id: true, name: true, description: true, imageUrl: true, sortOrder: true },
  },
} satisfies Prisma.DestinationSelect;

export const DESTINATION_SNAPSHOT_SELECT = {
  name: true,
  slug: true,
  region: true,
  summary: true,
  description: true,
  seasonMonths: true,
  travelTips: true,
  latitude: true,
  longitude: true,
  isFeatured: true,
  isPublished: true,
  sortOrder: true,
} satisfies Prisma.DestinationSelect;

export type DestinationListRow = Prisma.DestinationGetPayload<{
  select: typeof DESTINATION_LIST_SELECT;
}>;
export type DestinationDetailRow = Prisma.DestinationGetPayload<{
  select: typeof DESTINATION_DETAIL_SELECT;
}>;
export type DestinationSnapshotRow = Prisma.DestinationGetPayload<{
  select: typeof DESTINATION_SNAPSHOT_SELECT;
}>;

export function toAdminDestinationListItem(row: DestinationListRow): AdminDestinationListItemDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    region: row.region,
    summary: row.summary,
    isPublished: row.isPublished,
    isFeatured: row.isFeatured,
    sortOrder: row.sortOrder,
    bestSeason: deriveBestSeason(row.seasonMonths),
    coverImageUrl: row.images[0]?.url ?? null,
    createdBy: row.createdBy,
    archivedAt: row.deletedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toImage(row: DestinationDetailRow['images'][number]): AdminDestinationImageDto {
  return { id: row.id, url: row.url, caption: row.caption, sortOrder: row.sortOrder };
}

function toAttraction(row: DestinationDetailRow['attractions'][number]): AdminAttractionDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    imageUrl: row.imageUrl,
    sortOrder: row.sortOrder,
  };
}

export function toAdminDestinationDetail(row: DestinationDetailRow): AdminDestinationDetailDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    region: row.region,
    summary: row.summary,
    description: row.description,
    seasonMonths: row.seasonMonths,
    bestSeason: deriveBestSeason(row.seasonMonths),
    travelTips: row.travelTips,
    latitude: row.latitude,
    longitude: row.longitude,
    isFeatured: row.isFeatured,
    isPublished: row.isPublished,
    sortOrder: row.sortOrder,
    images: row.images.map(toImage),
    attractions: row.attractions.map(toAttraction),
    createdBy: row.createdBy,
    archivedAt: row.deletedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
