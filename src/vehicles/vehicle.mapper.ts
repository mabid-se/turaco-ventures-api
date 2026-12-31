/**
 * Prisma selects and row-to-response mapping for the admin vehicle routes.
 * `cost_price` is always read from the database and dropped here unless the
 * caller may see it, so no response builder can forget the rule.
 */

import { pickCoverImageUrl } from '../common/listing/public-listing.logic.js';
import { CREATOR_SELECT } from '../common/listing/content-creator.select.js';
import type { Prisma } from '../generated/prisma/client.js';
import { formatVendorCode } from '../vendors/vendors.logic.js';
import type {
  AdminVehicleDetailDto,
  AdminVehicleImageDto,
  AdminVehicleListItemDto,
  VehicleVendorRefDto,
} from './dto/vehicle-response.dto.js';
import { presentVehicleRate } from './vehicles.logic.js';

const ACTIVE = { deletedAt: null } as const;
const IMAGE_ORDER = [{ sortOrder: 'asc' }, { id: 'asc' }] as const;

export const VEHICLE_RATE_SELECT = {
  id: true,
  pricePerDay: true,
  costPrice: true,
  validFrom: true,
  validTo: true,
  seasonLabel: true,
  deletedAt: true,
  updatedAt: true,
} satisfies Prisma.VehicleRateSelect;

export const VEHICLE_LIST_SELECT = {
  id: true,
  slug: true,
  name: true,
  type: true,
  capacity: true,
  isPublished: true,
  isPricePublic: true,
  deletedAt: true,
  updatedAt: true,
  createdBy: CREATOR_SELECT,
  vendor: { select: { id: true, name: true, codeNumber: true } },
  images: { where: ACTIVE, select: { url: true, sortOrder: true }, orderBy: [...IMAGE_ORDER] },
  _count: { select: { rates: { where: ACTIVE } } },
} satisfies Prisma.VehicleSelect;

export const VEHICLE_DETAIL_SELECT = {
  id: true,
  slug: true,
  name: true,
  type: true,
  capacity: true,
  description: true,
  features: true,
  isPublished: true,
  isPricePublic: true,
  createdAt: true,
  deletedAt: true,
  updatedAt: true,
  createdBy: CREATOR_SELECT,
  vendor: { select: { id: true, name: true, codeNumber: true } },
  images: {
    where: ACTIVE,
    select: { id: true, url: true, caption: true, sortOrder: true },
    orderBy: [...IMAGE_ORDER],
  },
  rates: {
    where: ACTIVE,
    select: VEHICLE_RATE_SELECT,
    orderBy: [{ validFrom: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }],
  },
} satisfies Prisma.VehicleSelect;

type VehicleListRow = Prisma.VehicleGetPayload<{ select: typeof VEHICLE_LIST_SELECT }>;
type VehicleDetailRow = Prisma.VehicleGetPayload<{ select: typeof VEHICLE_DETAIL_SELECT }>;

function toVendorRef(
  vendor: { id: string; name: string; codeNumber: number } | null,
): VehicleVendorRefDto | null {
  if (vendor === null) return null;
  return { id: vendor.id, name: vendor.name, code: formatVendorCode(vendor.codeNumber) };
}

function iso(value: Date | null): string | null {
  return value === null ? null : value.toISOString();
}

export function toVehicleImage(row: AdminVehicleImageDto): AdminVehicleImageDto {
  return { id: row.id, url: row.url, caption: row.caption, sortOrder: row.sortOrder };
}

export function toVehicleListItem(row: VehicleListRow): AdminVehicleListItemDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    type: row.type,
    capacity: row.capacity,
    vendor: toVendorRef(row.vendor),
    isPublished: row.isPublished,
    isPricePublic: row.isPricePublic,
    coverImageUrl: pickCoverImageUrl(row.images),
    rateCount: row._count.rates,
    createdBy: row.createdBy,
    archivedAt: iso(row.deletedAt),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toVehicleDetail(
  row: VehicleDetailRow,
  showCostPrice: boolean,
): AdminVehicleDetailDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    type: row.type,
    capacity: row.capacity,
    description: row.description,
    features: row.features,
    vendor: toVendorRef(row.vendor),
    isPublished: row.isPublished,
    isPricePublic: row.isPricePublic,
    images: row.images.map(toVehicleImage),
    rates: row.rates.map((rate) => presentVehicleRate(rate, showCostPrice)),
    createdBy: row.createdBy,
    archivedAt: iso(row.deletedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
