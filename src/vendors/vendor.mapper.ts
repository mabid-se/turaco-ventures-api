import type { Prisma } from '../generated/prisma/client.js';
import type { VendorBankAccountDto } from './dto/vendor-bank-account-response.dto.js';
import type { VendorDetailResponseDto, VendorListItemDto } from './dto/vendor-response.dto.js';
import { formatVendorCode } from './vendors.logic.js';

/**
 * Prisma rows to response DTOs. The vendor code is stored as a whole number and
 * shown as `TVN-007`, and the database column `deleted_at` is shown as
 * `archivedAt`, so the web never sees database names.
 */

export const VENDOR_LIST_SELECT = {
  id: true,
  codeNumber: true,
  name: true,
  types: true,
  contactPerson: true,
  phone: true,
  city: true,
  deletedAt: true,
  updatedAt: true,
} satisfies Prisma.VendorSelect;

const LINK_SELECT = { select: { id: true, name: true, slug: true } } as const;

/** Linked hotels and vehicles, active rows only, A to Z. */
export const VENDOR_DETAIL_SELECT = {
  ...VENDOR_LIST_SELECT,
  secondaryContactName: true,
  secondaryPhone: true,
  address: true,
  notes: true,
  createdAt: true,
  hotels: {
    where: { deletedAt: null },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...LINK_SELECT,
  },
  vehicles: {
    where: { deletedAt: null },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    ...LINK_SELECT,
  },
} satisfies Prisma.VendorSelect;

export type VendorListRow = Prisma.VendorGetPayload<{ select: typeof VENDOR_LIST_SELECT }>;
export type VendorDetailRow = Prisma.VendorGetPayload<{ select: typeof VENDOR_DETAIL_SELECT }>;

export function toVendorListItem(row: VendorListRow): VendorListItemDto {
  return {
    id: row.id,
    code: formatVendorCode(row.codeNumber),
    name: row.name,
    types: row.types,
    contactPerson: row.contactPerson,
    phone: row.phone,
    city: row.city,
    archivedAt: row.deletedAt === null ? null : row.deletedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toVendorDetail(row: VendorDetailRow): VendorDetailResponseDto {
  return {
    id: row.id,
    code: formatVendorCode(row.codeNumber),
    name: row.name,
    types: row.types,
    contactPerson: row.contactPerson,
    phone: row.phone,
    secondaryContactName: row.secondaryContactName,
    secondaryPhone: row.secondaryPhone,
    city: row.city,
    address: row.address,
    notes: row.notes,
    hotels: row.hotels,
    vehicles: row.vehicles,
    archivedAt: row.deletedAt === null ? null : row.deletedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** The vendor fields a log line and `describeVendorChange` compare. */
export const VENDOR_SNAPSHOT_SELECT = {
  name: true,
  types: true,
  phone: true,
  contactPerson: true,
  secondaryContactName: true,
  secondaryPhone: true,
  city: true,
  address: true,
  notes: true,
} satisfies Prisma.VendorSelect;

export type VendorSnapshotRow = Prisma.VendorGetPayload<{ select: typeof VENDOR_SNAPSHOT_SELECT }>;

/** One bank account row; the list order comes from `sort_order` in the query. */
export const BANK_ACCOUNT_SELECT = {
  id: true,
  bankName: true,
  accountNumber: true,
  accountTitle: true,
  branch: true,
  notes: true,
} satisfies Prisma.VendorBankAccountSelect;

export type VendorBankAccountRow = Prisma.VendorBankAccountGetPayload<{
  select: typeof BANK_ACCOUNT_SELECT;
}>;

export function toVendorBankAccount(row: VendorBankAccountRow): VendorBankAccountDto {
  return {
    id: row.id,
    bankName: row.bankName,
    accountNumber: row.accountNumber,
    accountTitle: row.accountTitle,
    branch: row.branch,
    notes: row.notes,
  };
}
