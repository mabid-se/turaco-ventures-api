import type { Role } from '../auth/permissions.js';
import { normalizeEmail } from '../staff/staff.logic.js';

/**
 * Pure rules for the first super admin seed. No Nest, no Prisma, no I/O: the
 * variables arrive as a plain object and the tests read the answer.
 */

export const DEFAULT_SUPER_ADMIN_NAME = 'Super Admin';
export const SUPER_ADMIN_NAME_MAX_LENGTH = 100;
export const SUPER_ADMIN_PASSWORD_MIN_LENGTH = 8;
export const SUPER_ADMIN_PASSWORD_MAX_LENGTH = 128;

export const SUPER_ADMIN_SEED_MESSAGES = {
  halfPair: 'Set both SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD, or neither',
  email: 'SEED_SUPER_ADMIN_EMAIL must be a valid email address',
  password: 'SEED_SUPER_ADMIN_PASSWORD must be 8 to 128 characters',
  name: 'SEED_SUPER_ADMIN_NAME must be 1 to 100 characters',
} as const;

export type SuperAdminSeedInput = {
  email: string;
  name: string;
  password: string;
};

export type SuperAdminSeedReadResult =
  | { kind: 'skip' }
  | { kind: 'error'; message: string }
  | { kind: 'input'; input: SuperAdminSeedInput };

export type ExistingSuperAdminUser = {
  id: string;
  role: Role;
  isActive: boolean;
};

export type ExistingUserDecision =
  | { kind: 'create' }
  | { kind: 'unchanged'; userId: string }
  | { kind: 'deactivated'; userId: string }
  | { kind: 'refuse'; role: Role };

/** `name@domain`: one `@`, no spaces, and a dot in the domain. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * An unset name means "Super Admin"; a name that was set but is blank after
 * trimming is a mistake the owner should see, not a silent default.
 */
function readName(rawName: string | undefined): string | null {
  if (rawName === undefined) {
    return DEFAULT_SUPER_ADMIN_NAME;
  }
  const name = rawName.trim();
  return name.length === 0 || name.length > SUPER_ADMIN_NAME_MAX_LENGTH ? null : name;
}

/** The variables when they are set; returns the first problem it finds. */
function buildInput(
  rawEmail: string,
  password: string,
  rawName: string | undefined,
): { kind: 'error'; message: string } | { kind: 'input'; input: SuperAdminSeedInput } {
  if (rawEmail.length === 0 || password.length === 0) {
    return { kind: 'error', message: SUPER_ADMIN_SEED_MESSAGES.halfPair };
  }
  if (!EMAIL_PATTERN.test(rawEmail)) {
    return { kind: 'error', message: SUPER_ADMIN_SEED_MESSAGES.email };
  }
  if (
    password.length < SUPER_ADMIN_PASSWORD_MIN_LENGTH ||
    password.length > SUPER_ADMIN_PASSWORD_MAX_LENGTH
  ) {
    return { kind: 'error', message: SUPER_ADMIN_SEED_MESSAGES.password };
  }

  const name = readName(rawName);
  if (name === null) {
    return { kind: 'error', message: SUPER_ADMIN_SEED_MESSAGES.name };
  }

  return {
    kind: 'input',
    input: { email: normalizeEmail(rawEmail), name, password },
  };
}

/**
 * The seed's input, one of: skip (no email and no password), an error message
 * for a wrong variable, or the normalized email, name and password to use.
 * Every message names the variable and never its value.
 */
export function readSuperAdminSeedInput(
  env: Record<string, string | undefined>,
): SuperAdminSeedReadResult {
  const rawEmail = env.SEED_SUPER_ADMIN_EMAIL?.trim() ?? '';
  // The password is used exactly as typed, so it is never trimmed.
  const password = env.SEED_SUPER_ADMIN_PASSWORD ?? '';

  if (rawEmail.length === 0 && password.length === 0) {
    return { kind: 'skip' };
  }

  return buildInput(rawEmail, password, env.SEED_SUPER_ADMIN_NAME);
}

/**
 * What to do when the email is already in the `user` table. An existing
 * super admin is never rewritten (a changed password must survive a rerun);
 * any other role is refused, because the seed must never grant a staff role.
 */
export function decideExistingUser(user: ExistingSuperAdminUser | null): ExistingUserDecision {
  if (user === null) {
    return { kind: 'create' };
  }
  if (user.role !== 'super_admin') {
    return { kind: 'refuse', role: user.role };
  }
  return user.isActive
    ? { kind: 'unchanged', userId: user.id }
    : { kind: 'deactivated', userId: user.id };
}

/** The one refusal message; it carries the existing role and no email. */
export function refuseExistingUserMessage(role: string): string {
  return (
    'A user with SEED_SUPER_ADMIN_EMAIL already exists with the role ' +
    `${role}; the seed never promotes an existing account`
  );
}
