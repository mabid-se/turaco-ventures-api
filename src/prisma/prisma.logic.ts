/**
 * Pure Prisma target resolution. It decides which connection string the Prisma
 * client must use and enforces the rule that test runs can only ever point at a
 * database whose name ends in `_test`. No Nest, no Prisma and no I/O here.
 */

import { hasTestDatabaseName, TEST_DATABASE_SUFFIX } from '../config/config.logic.js';
import type { NodeEnv } from '../config/config.types.js';

export type DatabaseTarget = {
  nodeEnv: NodeEnv;
  databaseUrl?: string;
  testDatabaseUrl?: string;
};

/** Raised when the Prisma target is missing or unsafe. Never carries a URL. */
export class PrismaConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PrismaConfigError';
  }
}

/** Keeps the "postgres only" rule local, so a bad URL fails before any query. */
function isPostgresUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'postgresql:' || protocol === 'postgres:';
  } catch {
    return false;
  }
}

/**
 * The test database is the only target a test run may use. Anything else fails
 * before a single query runs, so a wrong `.env` can never wipe real data.
 */
export function requireTestDatabaseUrl(value: string | undefined): string {
  const trimmed = value?.trim();
  if (trimmed === undefined || trimmed.length === 0) {
    throw new PrismaConfigError(
      'TEST_DATABASE_URL is required when NODE_ENV=test (no live value provided).',
    );
  }
  if (!isPostgresUrl(trimmed)) {
    throw new PrismaConfigError('TEST_DATABASE_URL must be a postgres connection string.');
  }
  if (!hasTestDatabaseName(trimmed)) {
    throw new PrismaConfigError(
      `TEST_DATABASE_URL must point at a database whose name ends with "${TEST_DATABASE_SUFFIX}".`,
    );
  }
  return trimmed;
}

/**
 * Which connection string the app should use: the protected test database in
 * test runs, the development database otherwise, and nothing at all for the
 * OpenAPI export (which must run without a database).
 */
export function resolveDatabaseUrl(target: DatabaseTarget): string | undefined {
  if (target.nodeEnv === 'test') {
    return requireTestDatabaseUrl(target.testDatabaseUrl);
  }
  return target.databaseUrl;
}

/**
 * Prisma's CLI (the Rust schema engine) gives up on a connection after 5
 * seconds, and it tries the resolved addresses one by one without Node's
 * "Happy Eyeballs" race. On a machine where the IPv6 TLS handshake to Neon
 * hangs, the engine spends the whole budget on IPv6 and reports `P1001` while
 * the Node `pg` driver connects fine. Raising the budget lets the engine fall
 * back to IPv4 and finish. A value already in the URL wins.
 */
export function withConnectTimeout(url: string, seconds = 60): string {
  if (/[?&]connect_timeout=/i.test(url)) {
    return url;
  }
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}connect_timeout=${seconds}`;
}

/**
 * The limits every `$transaction` gets (M0-11). Prisma's own defaults are 2
 * seconds to start and 5 to run. Starting needs a database connection, and the
 * first one can take longer than 2 seconds to open (a slow network, or Neon
 * waking from sleep), so a transaction that ran no query before it failed with
 * "Unable to start a transaction in the given time".
 */
export const TRANSACTION_LIMITS = { maxWait: 10_000, timeout: 15_000 } as const;
