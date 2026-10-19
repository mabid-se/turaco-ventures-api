/**
 * Test-side safety guard. Every e2e setup calls this before touching the
 * database, so a wrong `TEST_DATABASE_URL` stops the run instead of resetting
 * real data. The rule itself lives in the pure `prisma.logic.ts`.
 */

import { requireTestDatabaseUrl as requireSafeTestDatabaseUrl } from '../../src/prisma/prisma.logic.js';

export function requireTestDatabaseUrl(env: Record<string, string | undefined>): string {
  return requireSafeTestDatabaseUrl(env.TEST_DATABASE_URL);
}
