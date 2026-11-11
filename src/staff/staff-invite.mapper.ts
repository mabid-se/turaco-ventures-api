import type { StaffRole } from '../auth/permissions.js';
import type { Prisma, UserRole } from '../generated/prisma/client.js';
import type { StaffInviteResponseDto } from './dto/staff-invite-response.dto.js';
import { inviteStatus, type InviteRecord } from './staff.logic.js';

/** Columns every invite list row needs; the token and its hash never leave. */
export const INVITE_SELECT = {
  id: true,
  email: true,
  role: true,
  expiresAt: true,
  createdAt: true,
  invitedBy: { select: { id: true, name: true } },
} satisfies Prisma.StaffInviteSelect;

export type InviteRow = {
  id: string;
  email: string;
  role: UserRole;
  expiresAt: Date;
  createdAt: Date;
  invitedBy: { id: string; name: string } | null;
};

export type InviteRecordRow = InviteRecord & {
  id: string;
  email: string;
  role: UserRole;
};

export type AcceptTransactionInput = {
  tokenHash: string;
  name: string;
  passwordHash: string;
  now: Date;
};

export type AcceptResult = {
  email: string;
  role: UserRole;
  inviteId: string;
  userId: string;
};

/** A lost write conflict is retried once; anything else is a real error. */
export const MAX_TRANSACTION_ATTEMPTS = 2;

export function isRetryableTransactionError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const code = (error as { code?: unknown }).code;
  return code === 'P2034' || code === 'P2028';
}

/** Prisma's unique-constraint error, without importing the error class. */
export function isUniqueClash(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
  );
}

/** The list only ever holds rows with no `acceptedAt` and no `revokedAt`. */
export function toStaffInvite(row: InviteRow, now: Date): StaffInviteResponseDto {
  const expired = inviteStatus({ ...row, acceptedAt: null, revokedAt: null }, now) === 'expired';
  return {
    id: row.id,
    email: row.email,
    role: row.role as StaffRole,
    status: expired ? 'expired' : 'pending',
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    invitedBy: row.invitedBy,
  };
}
