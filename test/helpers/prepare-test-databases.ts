import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { promisify } from 'node:util';
import pg from 'pg';
import { requireTestDatabaseUrl } from './test-db-guard.js';
import { databaseName } from './test-groups.js';

/**
 * Creates and migrates the local test databases before the HTTP tests start
 * (M9-13). It only ever adds: nothing here drops or empties a database.
 */

const DATABASE_MISSING = '3D000';
const NOT_ALLOWED = '42501';

const run = promisify(execFile);

/** Every migration in the repo, oldest first. */
export function migrationNames(): string[] {
  return readdirSync('prisma/migrations', { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function codeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : '';
}

async function connect(url: string): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
  try {
    await client.connect();
    return client;
  } catch (error) {
    if (codeOf(error) === 'ECONNREFUSED') {
      throw new Error(
        `Postgres at ${new URL(url).host} is not reachable. Start it first: docs/SETUP-LOCAL-TEST-DB.md, step 3.`,
      );
    }
    throw error;
  }
}

async function createDatabase(url: string): Promise<void> {
  const name = databaseName(url);
  const server = new URL(url);
  server.pathname = '/postgres';
  const client = await connect(server.toString());
  try {
    await client.query(`CREATE DATABASE ${pg.escapeIdentifier(name)}`);
  } catch (error) {
    if (codeOf(error) === NOT_ALLOWED) {
      throw new Error(
        `The Postgres user in TEST_DATABASE_URL may not create the database ${name}. Create it by hand: CREATE DATABASE ${name};`,
      );
    }
    throw error;
  } finally {
    await client.end();
  }
}

/** The names of the migrations a database has, or `undefined` when it does not exist. */
async function appliedMigrations(url: string): Promise<string[] | undefined> {
  let client: pg.Client;
  try {
    client = await connect(url);
  } catch (error) {
    if (codeOf(error) === DATABASE_MISSING) {
      return undefined;
    }
    throw error;
  }
  try {
    const table = await client.query("SELECT to_regclass('public._prisma_migrations') AS name");
    if (table.rows[0]?.name === null) {
      return [];
    }
    const applied = await client.query<{ migration_name: string }>(
      'SELECT migration_name FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
    );
    return applied.rows.map((row) => row.migration_name);
  } finally {
    await client.end();
  }
}

async function migrate(url: string): Promise<void> {
  const args = ['migrate', 'deploy', '--config', 'prisma.test.config.ts'];
  await run(process.execPath, ['node_modules/prisma/build/index.js', ...args], {
    env: { ...process.env, TEST_GROUP_DATABASE_URL: url },
  });
}

export async function prepareTestDatabases(urls: readonly string[]): Promise<void> {
  // Every name is checked before the first database is touched.
  for (const url of urls) {
    requireTestDatabaseUrl({ TEST_DATABASE_URL: url });
  }
  const outdated: string[] = [];
  for (const url of urls) {
    const applied = await appliedMigrations(url);
    if (applied === undefined) {
      await createDatabase(url);
    }
    if (migrationNames().some((name) => !applied?.includes(name))) {
      outdated.push(url);
    }
  }
  await Promise.all(outdated.map(migrate));
}
