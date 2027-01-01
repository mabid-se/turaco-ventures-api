import type { TestProject } from 'vitest/node';
import { loadTestGroups } from '../helpers/load-test-groups.js';
import { prepareTestDatabases } from '../helpers/prepare-test-databases.js';
import { databaseName, isLocalDatabase } from '../helpers/test-groups.js';

declare module 'vitest' {
  interface ProvidedContext {
    testDatabaseUrls: string[];
  }
}

/** Runs once, before any HTTP test: the databases exist and are up to date (M9-13). */
export default async function setup(project: TestProject): Promise<void> {
  const { urls } = loadTestGroups();
  console.log(`HTTP tests in ${urls.length} group(s): ${urls.map(databaseName).join(', ')}`);
  // A database on another server (Neon) is migrated by hand, as before.
  if (urls.every(isLocalDatabase)) {
    await prepareTestDatabases(urls);
  }
  project.provide('testDatabaseUrls', urls);
}
