import type { Role } from '../auth/permissions.js';
import { toDateOnly } from '../common/listing/public-listing.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { MeResponseDto } from './dto/me-response.dto.js';
import { signInMethods, type PreferredContactValue } from './profile.logic.js';

/**
 * The one column list for /me. Selecting explicitly keeps session tokens,
 * account rows and password hashes out of the response by construction: of
 * the account rows only the provider name is read, for the sign-in methods.
 */
export const ME_SELECT = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  phone: true,
  secondPhone: true,
  city: true,
  preferredContact: true,
  emergencyContactName: true,
  emergencyContactPhone: true,
  dateOfBirth: true,
  lastSignInAt: true,
  role: true,
  isActive: true,
  createdAt: true,
  accounts: { select: { providerId: true } },
} satisfies Prisma.UserSelect;

export type MeUserRow = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  phone: string | null;
  secondPhone: string | null;
  city: string | null;
  preferredContact: PreferredContactValue | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  dateOfBirth: Date | null;
  lastSignInAt: Date | null;
  role: Role;
  isActive: boolean;
  createdAt: Date;
  accounts: Array<{ providerId: string }>;
};

/** Both parts or nothing: the logic always writes them together. */
function emergencyContact(row: MeUserRow): MeResponseDto['emergencyContact'] {
  if (row.emergencyContactName === null || row.emergencyContactPhone === null) {
    return null;
  }
  return { name: row.emergencyContactName, phone: row.emergencyContactPhone };
}

/** Prisma models never leave the service; dates become UTC ISO strings here. */
export function toMeResponse(row: MeUserRow): MeResponseDto {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    image: row.image,
    phone: row.phone,
    secondPhone: row.secondPhone,
    city: row.city,
    preferredContact: row.preferredContact,
    emergencyContact: emergencyContact(row),
    dateOfBirth: row.dateOfBirth === null ? null : toDateOnly(row.dateOfBirth),
    lastSignInAt: row.lastSignInAt === null ? null : row.lastSignInAt.toISOString(),
    signInMethods: signInMethods(row.accounts.map((account) => account.providerId)),
    role: row.role,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}
