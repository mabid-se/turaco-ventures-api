/**
 * Pure rules for hotels, room types and rates (M3-03). No Nest, no Prisma and
 * no I/O, so the defaults, the cost-price visibility and the messages are unit
 * tested on their own.
 */

import { hasPermission } from '../auth/permissions.js';
import { formatDate } from '../common/format/format-date.logic.js';
import type { RateClash } from '../common/rates/rate-periods.logic.js';

export const HOTEL_NOT_FOUND_MESSAGE = 'Hotel not found';
export const ROOM_TYPE_NOT_FOUND_MESSAGE = 'Room type not found';
export const RATE_NOT_FOUND_MESSAGE = 'Rate not found';
export const NO_CHANGES_MESSAGE = 'Send at least one field to change';
export const DESTINATION_LINK_MESSAGE = 'Choose an active destination';
export const VENDOR_LINK_MESSAGE = 'Choose an active hotel vendor';
export const COST_PRICE_FORBIDDEN_MESSAGE = 'Only the super admin can set the cost price';
export const ALWAYS_VALID_RATE_CONFLICT_MESSAGE = 'This room type already has an always-valid rate';
export const NOT_THIS_HOTEL_MESSAGE = 'This item does not belong to this hotel';

export type HotelCreateInput = {
  destinationId: string;
  vendorId?: string | null;
  name: string;
  address: string;
  starRating?: number | null;
  amenities?: string[];
  isPublished?: boolean;
  isPricePublic?: boolean;
};

export type HotelWriteData = {
  destinationId: string;
  vendorId: string | null;
  name: string;
  address: string;
  starRating: number | null;
  amenities: string[];
  isPublished: boolean;
  isPricePublic: boolean;
};

export type ChangeResult =
  { ok: true; data: Record<string, unknown>; fields: string[] } | { ok: false; message: string };

export type RateRow = {
  id: string;
  pricePerNight: number;
  costPrice: number | null;
  validFrom: Date | null;
  validTo: Date | null;
  seasonLabel: string | null;
  deletedAt: Date | null;
  updatedAt: Date;
};

export type RateView = {
  id: string;
  pricePerNight: number;
  costPrice?: number | null;
  validFrom: string | null;
  validTo: string | null;
  seasonLabel: string | null;
  archivedAt: string | null;
  updatedAt: string;
};

/** A new hotel starts hidden, with its price hidden and nothing optional set. */
export function buildCreateHotelData(input: HotelCreateInput): HotelWriteData {
  return {
    destinationId: input.destinationId,
    vendorId: input.vendorId ?? null,
    name: input.name.trim(),
    address: input.address.trim(),
    starRating: input.starRating ?? null,
    amenities: (input.amenities ?? []).map((amenity) => amenity.trim()),
    isPublished: input.isPublished ?? false,
    isPricePublic: input.isPricePublic ?? false,
  };
}

/**
 * The fields a PATCH really sends (`undefined` means "not sent"; `null` clears).
 * The DTO already refused `null` for fields that cannot be cleared.
 */
export function pickChanges(input: Record<string, unknown>, keys: readonly string[]): ChangeResult {
  const data: Record<string, unknown> = {};
  for (const key of keys) {
    if (input[key] !== undefined) data[key] = input[key];
  }
  const fields = Object.keys(data);
  return fields.length === 0
    ? { ok: false, message: NO_CHANGES_MESSAGE }
    : { ok: true, data, fields };
}

/** Only the super admin may see or send a vendor cost price (decision 30). */
export function canSeeCostPrice(role: string): boolean {
  return hasPermission(role, 'rates:cost-price');
}

/**
 * A body that carries `costPrice` at all (even `null`) needs the permission.
 * DTO instances can hold the key as `undefined` when it was not sent, so the
 * check is on the value, not on the key.
 */
export function costPriceForbidden(role: string, body: object): boolean {
  const sent = (body as { costPrice?: unknown }).costPrice !== undefined;
  return sent && !canSeeCostPrice(role);
}

function dateOnly(value: Date | null): string | null {
  return value === null ? null : value.toISOString().slice(0, 10);
}

/** The rate as the API shows it; the `costPrice` key is left out unless allowed. */
export function presentRate(row: RateRow, showCostPrice: boolean): RateView {
  const view: RateView = {
    id: row.id,
    pricePerNight: row.pricePerNight,
    validFrom: dateOnly(row.validFrom),
    validTo: dateOnly(row.validTo),
    seasonLabel: row.seasonLabel,
    archivedAt: row.deletedAt === null ? null : row.deletedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
  return showCostPrice ? { ...view, costPrice: row.costPrice } : view;
}

export function rateClashMessage(clash: RateClash): string {
  if (clash.kind === 'always-valid') return ALWAYS_VALID_RATE_CONFLICT_MESSAGE;
  return `These dates overlap the rate from ${formatDate(clash.validFrom)} to ${formatDate(clash.validTo)}`;
}

export function roomTypeNameConflictMessage(name: string): string {
  return `This hotel already has a room type named ${name}`;
}
