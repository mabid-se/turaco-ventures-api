import { requireTestDatabaseUrl } from './test-db-guard.js';

/**
 * Pure rules for running the HTTP tests in groups (M9-13). Each group has its
 * own database, because every test file empties the one it runs on.
 */

type Settings = Record<string, string | undefined>;

const DEFAULT_GROUPS = 4;
const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '[::1]'];

/**
 * The project's `.env` wins over a setting on the computer, which may name
 * another project's database. CI has no `.env`, so there the setting is used.
 */
export function resolveTestDatabaseUrl(envFile: Settings, computer: Settings): string {
  const fromFile = envFile.TEST_DATABASE_URL?.trim() ?? '';
  return requireTestDatabaseUrl(fromFile.length > 0 ? envFile : computer);
}

export function isLocalDatabase(url: string): boolean {
  return LOCAL_HOSTS.includes(new URL(url).hostname);
}

/** Groups need several databases, so a database on another server (Neon) always gets one. */
export function resolveGroupCount(setting: string | undefined, url: string): number {
  const value = setting?.trim() ?? '';
  if (value.length > 0 && !/^[1-8]$/.test(value)) {
    throw new Error('TEST_GROUPS must be a whole number, 1 to 8.');
  }
  if (!isLocalDatabase(url)) {
    return 1;
  }
  return value.length > 0 ? Number(value) : DEFAULT_GROUPS;
}

/** `turaco_test` in four groups becomes `turaco_1_test` to `turaco_4_test`. */
export function groupDatabaseUrls(url: string, groups: number): string[] {
  const base = requireTestDatabaseUrl({ TEST_DATABASE_URL: url });
  if (groups === 1) {
    return [base];
  }
  return Array.from({ length: groups }, (_, index) => {
    const own = new URL(base);
    own.pathname = own.pathname.replace(/_test$/, `_${index + 1}_test`);
    return own.toString();
  });
}

/** Vitest numbers its workers from 1, and never gives two running workers the same number. */
export function groupDatabaseUrl(urls: readonly string[], workerId: string | undefined): string {
  const url = urls[Number(workerId) - 1];
  if (url === undefined) {
    throw new Error(`There is no test database for test worker ${workerId ?? '(no number)'}.`);
  }
  return url;
}

export function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.slice(1));
}
