/**
 * Pure rules for vehicles and their day rates (M3-04). No Nest, no Prisma and
 * no I/O, so the defaults, the rate view and the messages are unit tested on
 * their own. The date rule lives in `common/rates/rate-periods.logic.ts` and
 * the cost-price rule in `common/rates/cost-price.logic.ts`.
 */

import { formatDate } from '../common/format/format-date.logic.js';
import type { RateClash } from '../common/rates/rate-periods.logic.js';

export const VEHICLE_NOT_FOUND_MESSAGE = 'Vehicle not found';
export const RATE_NOT_FOUND_MESSAGE = 'Rate not found';
export const NO_CHANGES_MESSAGE = 'Send at least one field to change';
export const VENDOR_LINK_MESSAGE = 'Choose an active transport vendor';
export const ALWAYS_VALID_VEHICLE_RATE_MESSAGE = 'This vehicle already has an always-valid rate';
export const NOT_THIS_VEHICLE_MESSAGE = 'This item does not belong to this vehicle';

/** The same values as the Prisma `VehicleType` enum, kept here so this file stays Prisma-free. */
export const VEHICLE_TYPES = ['car', 'van', 'jeep', 'coaster', 'bus'] as const;
export type VehicleTypeValue = (typeof VEHICLE_TYPES)[number];

export type VehicleCreateInput = {
  vendorId?: string | null;
  name: string;
  type: VehicleTypeValue;
  capacity: number;
  description: string;
  features?: string[];
  isPublished?: boolean;
  isPricePublic?: boolean;
};

export type VehicleWriteData = {
  vendorId: string | null;
  name: string;
  type: VehicleTypeValue;
  capacity: number;
  description: string;
  features: string[];
  isPublished: boolean;
  isPricePublic: boolean;
};

export type ChangeResult =
  { ok: true; data: Record<string, unknown>; fields: string[] } | { ok: false; message: string };

export type VehicleRateRow = {
  id: string;
  pricePerDay: number;
  costPrice: number | null;
  validFrom: Date | null;
  validTo: Date | null;
  seasonLabel: string | null;
  deletedAt: Date | null;
  updatedAt: Date;
};

export type VehicleRateView = {
  id: string;
  pricePerDay: number;
  costPrice?: number | null;
  validFrom: string | null;
  validTo: string | null;
  seasonLabel: string | null;
  archivedAt: string | null;
  updatedAt: string;
};

/** A new vehicle starts hidden, with its price hidden, no features and no vendor. */
export function buildCreateVehicleData(input: VehicleCreateInput): VehicleWriteData {
  return {
    vendorId: input.vendorId ?? null,
    name: input.name.trim(),
    type: input.type,
    capacity: input.capacity,
    description: input.description.trim(),
    features: (input.features ?? []).map((feature) => feature.trim()),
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

function dateOnly(value: Date | null): string | null {
  return value === null ? null : value.toISOString().slice(0, 10);
}

/** The rate as the API shows it; the `costPrice` key is left out unless allowed. */
export function presentVehicleRate(row: VehicleRateRow, showCostPrice: boolean): VehicleRateView {
  const view: VehicleRateView = {
    id: row.id,
    pricePerDay: row.pricePerDay,
    validFrom: dateOnly(row.validFrom),
    validTo: dateOnly(row.validTo),
    seasonLabel: row.seasonLabel,
    archivedAt: row.deletedAt === null ? null : row.deletedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
  return showCostPrice ? { ...view, costPrice: row.costPrice } : view;
}

export function vehicleRateClashMessage(clash: RateClash): string {
  if (clash.kind === 'always-valid') return ALWAYS_VALID_VEHICLE_RATE_MESSAGE;
  return `These dates overlap the rate from ${formatDate(clash.validFrom)} to ${formatDate(clash.validTo)}`;
}
