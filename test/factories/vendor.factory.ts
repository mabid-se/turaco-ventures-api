import type { Prisma, PrismaClient, VendorType } from '../../src/generated/prisma/client.js';

/**
 * Builder for the vendor address book. Every call gets its own name so a test
 * can create several rows without thinking about collisions; `codeNumber` is
 * left to the database sequence, exactly like the API does.
 */

let counter = 0;

function nextNumber(): number {
  counter += 1;
  return counter;
}

export interface VendorOverrides {
  name?: string;
  types?: VendorType[];
  contactPerson?: string | null;
  phone?: string;
  secondaryContactName?: string | null;
  secondaryPhone?: string | null;
  city?: string | null;
  address?: string | null;
  notes?: string | null;
  deletedAt?: Date | null;
}

export async function createVendor(prisma: PrismaClient, overrides: VendorOverrides = {}) {
  const number = nextNumber();

  const defaults: Prisma.VendorUncheckedCreateInput = {
    name: `Vendor ${number}`,
    types: ['hotel'],
    contactPerson: null,
    phone: `+92300${String(1_000_000 + number).slice(-7)}`,
    secondaryContactName: null,
    secondaryPhone: null,
    city: 'Skardu',
    address: null,
    notes: null,
    deletedAt: null,
  };

  return prisma.vendor.create({ data: { ...defaults, ...overrides } });
}

export interface VendorBankAccountOverrides {
  bankName?: string;
  accountNumber?: string;
  accountTitle?: string;
  branch?: string | null;
  notes?: string | null;
  sortOrder?: number;
  deletedAt?: Date | null;
}

/** One row of the vendor's bank account list, saved the way the API saves it. */
export async function createVendorBankAccount(
  prisma: PrismaClient,
  vendorId: string,
  overrides: VendorBankAccountOverrides = {},
) {
  const number = nextNumber();
  const digits = String(number).padStart(4, '0');

  const defaults: Prisma.VendorBankAccountUncheckedCreateInput = {
    vendorId,
    bankName: 'Meezan Bank',
    accountNumber: `PK36MEZN000000000000${digits}`,
    accountTitle: 'Karim Baig',
    branch: null,
    notes: null,
    sortOrder: 0,
    deletedAt: null,
  };

  return prisma.vendorBankAccount.create({ data: { ...defaults, ...overrides } });
}

/** A published hotel linked to a vendor, for the detail and public-parity tests. */
export async function linkHotelToVendor(
  prisma: PrismaClient,
  hotelId: string,
  vendorId: string | null,
) {
  return prisma.hotel.update({ where: { id: hotelId }, data: { vendorId } });
}

/** A published vehicle linked to a vendor. */
export async function linkVehicleToVendor(
  prisma: PrismaClient,
  vehicleId: string,
  vendorId: string | null,
) {
  return prisma.vehicle.update({ where: { id: vehicleId }, data: { vendorId } });
}
