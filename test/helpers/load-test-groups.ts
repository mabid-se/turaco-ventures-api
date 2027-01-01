import { config } from 'dotenv';
import { groupDatabaseUrls, resolveGroupCount, resolveTestDatabaseUrl } from './test-groups.js';

/** The test address from `.env`, without changing `process.env`. */
export function loadTestDatabaseUrl(): string {
  const envFile: Record<string, string> = {};
  config({ processEnv: envFile, quiet: true });
  return resolveTestDatabaseUrl(envFile, process.env);
}

/** One database address for each group of HTTP tests (M9-13). */
export function loadTestGroups(): { urls: string[] } {
  const url = loadTestDatabaseUrl();
  return { urls: groupDatabaseUrls(url, resolveGroupCount(process.env.TEST_GROUPS, url)) };
}
