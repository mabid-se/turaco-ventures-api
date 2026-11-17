import { hasPermission, type Role } from '../auth/permissions.js';
import { formatDate } from '../common/format/format-date.logic.js';

/**
 * Pure rules for staff invites and staff changes. No Nest, no Prisma, no I/O:
 * the clock is always passed in, so the tests control time.
 */

/** Invite links stop working seven days after they are created (owner decision 2). */
export const INVITE_TTL_DAYS = 7;

export const STAFF_NOT_FOUND_MESSAGE = 'Staff member not found';
export const SELF_CHANGE_MESSAGE = 'You cannot change your own role or deactivate yourself';
export const LAST_SUPER_ADMIN_MESSAGE = 'There must be at least one active super admin';
export const INVITE_INVALID_MESSAGE = 'This invite link is not valid';
export const INVITE_EXPIRED_MESSAGE = 'This invite has expired. Ask for a new one.';
export const INVITE_ACCEPTED_MESSAGE = 'This invite was already accepted';
export const INVITE_NOT_FOUND_MESSAGE = 'Invite not found';
export const ACCOUNT_EXISTS_MESSAGE = 'An account with this email already exists';
export const STAFF_INVITE_SUBJECT = 'You have been invited to join Turaco Ventures';

export type InviteStatus = 'pending' | 'expired' | 'accepted' | 'revoked';

export type InviteRecord = {
  acceptedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
};

export type StaffChangeInput = {
  targetId: string;
  actorId: string;
  targetRole: Role;
  targetIsActive: boolean;
  requestedRole?: Role;
  requestedIsActive?: boolean;
  /** Active super admins in the database, including the acting one. */
  activeSuperAdminCount: number;
};

export type StaffChangeIssue = {
  status: 404 | 409;
  message: string;
};

/** Why a staff change takes a person's open leads away (M2-10, AC-11). */
export type LeadEligibilityLoss = { kind: 'deactivated' } | { kind: 'role'; role: Role };

export type StaffLeadEligibilityInput = {
  targetRole: Role;
  targetIsActive: boolean;
  requestedRole?: Role;
  requestedIsActive?: boolean;
};

/**
 * True when the change leaves a person who could hold leads unable to hold them
 * (deactivated, or moved to a role without `leads:update`). A change that keeps
 * the person assignable, or one that starts from a role without lead access,
 * unassigns nothing.
 */
export function losesLeadEligibility(input: StaffLeadEligibilityInput): boolean {
  return leadEligibilityLoss(input) !== null;
}

export function leadEligibilityLoss(input: StaffLeadEligibilityInput): LeadEligibilityLoss | null {
  const before = input.targetIsActive && hasPermission(input.targetRole, 'leads:update');
  const nextIsActive = input.requestedIsActive ?? input.targetIsActive;
  const nextRole = input.requestedRole ?? input.targetRole;
  const after = nextIsActive && hasPermission(nextRole, 'leads:update');

  if (!before || after) {
    return null;
  }
  return nextIsActive ? { kind: 'role', role: nextRole } : { kind: 'deactivated' };
}

/** Role names as people read them, for history notes (like the lead status labels). */
const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super admin',
  admin: 'Admin',
  sales: 'Sales',
  operations: 'Operations',
  accounts: 'Accounts',
  customer: 'Customer',
};

/** The one history note written on each unassigned lead. */
export function unassignNoteText(name: string, loss: LeadEligibilityLoss): string {
  return loss.kind === 'deactivated'
    ? `Unassigned from ${name} (deactivated)`
    : `Unassigned from ${name} (role changed to ${ROLE_LABELS[loss.role]})`;
}

/** The moment an invite created at `now` stops working. */
export function inviteExpiry(now: Date): Date {
  return new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * An invite's status is worked out from its timestamps, never stored:
 * accepted wins over revoked, and an invite expires exactly at `expiresAt`.
 */
export function inviteStatus(invite: InviteRecord, now: Date): InviteStatus {
  if (invite.acceptedAt !== null) {
    return 'accepted';
  }
  if (invite.revokedAt !== null) {
    return 'revoked';
  }
  return invite.expiresAt.getTime() <= now.getTime() ? 'expired' : 'pending';
}

/** One email spelling everywhere, so `Ayesha@Example.com` is `ayesha@example.com`. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** The link the invite email carries, built from the website origin and the token. */
export function buildInviteUrl(webUrl: string, token: string): string {
  return `${webUrl}/accept-invite?token=${token}`;
}

/** Plain-text invite email; the date is the one human-readable helper. */
export function inviteEmailText(input: { inviteUrl: string; expiresAt: Date }): string {
  return [
    'You have been invited to join the Turaco Ventures team.',
    '',
    'Open this link to set your name and password:',
    input.inviteUrl,
    '',
    `This link stops working on ${formatDate(input.expiresAt)}.`,
    'If you were not expecting this email, you can ignore it.',
  ].join('\n');
}

function losesSuperAdmin(input: StaffChangeInput): boolean {
  if (input.targetRole !== 'super_admin' || !input.targetIsActive) {
    return false;
  }
  const roleRemoved = input.requestedRole !== undefined && input.requestedRole !== 'super_admin';
  const deactivated = input.requestedIsActive === false;
  return roleRemoved || deactivated;
}

/**
 * The PATCH rules in one place. Returns `null` when the change is allowed,
 * otherwise the status and message the API answers with.
 */
export function checkStaffChange(input: StaffChangeInput): StaffChangeIssue | null {
  if (input.targetRole === 'customer') {
    return { status: 404, message: STAFF_NOT_FOUND_MESSAGE };
  }

  const roleChanged = input.requestedRole !== undefined && input.requestedRole !== input.targetRole;
  const selfDeactivation = input.requestedIsActive === false;
  if (input.targetId === input.actorId && (roleChanged || selfDeactivation)) {
    return { status: 409, message: SELF_CHANGE_MESSAGE };
  }

  if (losesSuperAdmin(input) && input.activeSuperAdminCount <= 1) {
    return { status: 409, message: LAST_SUPER_ADMIN_MESSAGE };
  }

  return null;
}
