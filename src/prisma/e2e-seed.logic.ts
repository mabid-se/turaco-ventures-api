import type { Role } from '../auth/permissions.js';
import { hasTestDatabaseName } from '../config/config.logic.js';
import {
  SUPER_ADMIN_PASSWORD_MAX_LENGTH,
  SUPER_ADMIN_PASSWORD_MIN_LENGTH,
} from './super-admin-seed.logic.js';

/**
 * Pure rules for the end-to-end test seed (spec M7-10). No Nest, no Prisma, no
 * I/O: the variables and the database URL arrive as plain values.
 */

export const E2E_SEED_MESSAGES = {
  database: 'The e2e seed runs only on a database whose name ends in _test',
  password: 'Set E2E_SEED_PASSWORD (8 to 128 characters)',
} as const;

export type E2eSeedAccount = {
  readonly role: Role;
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
};

/**
 * One account per role (Q1 A: fixed emails). The sales and operations names
 * match the web's `.maestro/env/env.example`, so its AD-02 and AD-14 flows work.
 */
export const E2E_SEED_ACCOUNTS: readonly E2eSeedAccount[] = [
  {
    role: 'super_admin',
    name: 'Test Super Admin',
    email: 'test-super-admin@example.com',
    phone: null,
  },
  { role: 'admin', name: 'Test Admin', email: 'test-admin@example.com', phone: null },
  { role: 'sales', name: 'Bilal Ahmed', email: 'test-sales@example.com', phone: '+923334445566' },
  { role: 'operations', name: 'Usman Tariq', email: 'test-operations@example.com', phone: null },
  { role: 'accounts', name: 'Test Accounts', email: 'test-accounts@example.com', phone: null },
  { role: 'customer', name: 'Test Customer', email: 'test-customer@example.com', phone: null },
];

export type E2eSeedReadResult =
  { kind: 'error'; message: string } | { kind: 'input'; password: string };

export type ExistingE2eSeedUser = { id: string; role: Role };

export type E2eSeedAccountDecision =
  { kind: 'create' } | { kind: 'unchanged'; userId: string } | { kind: 'refuse'; message: string };

/**
 * Checks the database name first (AC-2), then the shared password (AC-3, Q2 A).
 * The password is used exactly as typed, so it is never trimmed.
 */
export function readE2eSeedInput(
  env: Record<string, string | undefined>,
  databaseUrl: string | undefined,
): E2eSeedReadResult {
  if (databaseUrl === undefined || !hasTestDatabaseName(databaseUrl)) {
    return { kind: 'error', message: E2E_SEED_MESSAGES.database };
  }
  const password = env.E2E_SEED_PASSWORD ?? '';
  if (
    password.length < SUPER_ADMIN_PASSWORD_MIN_LENGTH ||
    password.length > SUPER_ADMIN_PASSWORD_MAX_LENGTH
  ) {
    return { kind: 'error', message: E2E_SEED_MESSAGES.password };
  }
  return { kind: 'input', password };
}

/**
 * A free email is created; the same role is left as it is (AC-6); any other
 * role is refused, because the seed never changes a role (AC-7).
 */
export function decideE2eSeedAccount(
  email: string,
  role: Role,
  existing: ExistingE2eSeedUser | null,
): E2eSeedAccountDecision {
  if (existing === null) {
    return { kind: 'create' };
  }
  if (existing.role === role) {
    return { kind: 'unchanged', userId: existing.id };
  }
  return {
    kind: 'refuse',
    message: `${email} already exists with the role ${existing.role}; the e2e seed never changes a role`,
  };
}
