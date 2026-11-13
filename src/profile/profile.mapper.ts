import type { Role } from '../auth/permissions.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { MeResponseDto } from './dto/me-response.dto.js';

/**
 * The one column list for /me. Selecting explicitly keeps session tokens,
 * account rows and password hashes out of the response by construction.
 */
export const ME_SELECT = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type MeUserRow = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  phone: string | null;
  role: Role;
  isActive: boolean;
  createdAt: Date;
};

/** Prisma models never leave the service; dates become UTC ISO strings here. */
export function toMeResponse(row: MeUserRow): MeResponseDto {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    image: row.image,
    phone: row.phone,
    role: row.role,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}
