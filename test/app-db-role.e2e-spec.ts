import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { requireTestDatabaseUrl } from './helpers/test-db-guard.js';
import { databaseName } from './helpers/test-groups.js';

/**
 * M7-05 AC-4 and AC-5: the database user the running API uses. The test runs
 * the owner's setup script on the test database under its own role name, then
 * connects as that role and checks what it may and may not do.
 */
const SCRIPT_PATH = 'src/tools/db-roles/app-role.sql';
// All databases on a server share their users, so each group has its own (M9-13).
const TEST_ROLE = `app_e2e_${databaseName(requireTestDatabaseUrl(process.env)).replaceAll(/\W/g, '_')}`;

function scriptFor(owner: string, database: string, password: string): string {
  return readFileSync(SCRIPT_PATH, 'utf8')
    .replaceAll(/\bneondb_owner\b/g, owner)
    .replaceAll(/\bneondb\b/g, database)
    .replaceAll(/\bturaco_app\b/g, TEST_ROLE)
    .replaceAll('CHANGE_ME_LONG_RANDOM_PASSWORD', password);
}

async function dropTestRole(owner: pg.Client): Promise<void> {
  const found = await owner.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [TEST_ROLE]);
  if (found.rowCount === 0) {
    return;
  }
  await owner.query(`DROP OWNED BY ${TEST_ROLE}`);
  await owner.query(`DROP ROLE ${TEST_ROLE}`);
}

async function expectDenied(client: pg.Client, sql: string, reason: RegExp): Promise<void> {
  await expect(client.query(sql)).rejects.toThrow(reason);
}

describe('App database user (M7-05)', () => {
  const ownerUrl = requireTestDatabaseUrl(process.env);
  const owner = new pg.Client({ connectionString: ownerUrl });
  let app: pg.Client;

  beforeAll(async () => {
    await owner.connect();
    await dropTestRole(owner);
    const identity = await owner.query<{ owner: string; database: string }>(
      'SELECT current_user AS owner, current_database() AS database',
    );
    const { owner: ownerRole, database } = identity.rows[0];
    const password = randomBytes(18).toString('base64url');
    await owner.query(scriptFor(ownerRole, database, password));

    const appUrl = new URL(ownerUrl);
    appUrl.username = TEST_ROLE;
    appUrl.password = password;
    app = new pg.Client({ connectionString: appUrl.toString() });
    await app.connect();
  });

  afterAll(async () => {
    await app?.end();
    await owner.query('DROP TABLE IF EXISTS m7_05_probe');
    await dropTestRole(owner);
    await owner.end();
  });

  it('AC-4 reads and writes rows', async () => {
    const name = `M7-05 probe ${randomBytes(4).toString('hex')}`;
    await app.query('BEGIN');
    try {
      const inserted = await app.query(
        `INSERT INTO expense_category (id, name, updated_at) VALUES (gen_random_uuid(), $1, now())
         RETURNING id`,
        [name],
      );
      const id = String(inserted.rows[0].id);
      await app.query('UPDATE expense_category SET name = $1 WHERE id = $2', [`${name}!`, id]);
      const read = await app.query('SELECT name FROM expense_category WHERE id = $1', [id]);
      expect(read.rows[0].name).toBe(`${name}!`);
      await app.query('DELETE FROM quotation_item WHERE false');
      await app.query('UPDATE payment SET note = note WHERE false');
    } finally {
      await app.query('ROLLBACK');
    }
  });

  it('AC-4 cannot create or drop tables', async () => {
    await expectDenied(app, 'CREATE TABLE m7_05_intruder (id int)', /permission denied/);
    await expectDenied(app, 'DROP TABLE payment', /must be owner/);
  });

  it('AC-4 cannot edit or delete audit entries', async () => {
    await expectDenied(app, 'UPDATE audit_log SET summary = summary WHERE false', /permission/);
    await expectDenied(app, 'DELETE FROM audit_log WHERE false', /permission denied/);
  });

  it('AC-4 cannot delete payments, expenses or quotations', async () => {
    for (const table of ['payment', 'expense', 'quotation']) {
      await expectDenied(app, `DELETE FROM ${table} WHERE false`, /permission denied/);
    }
  });

  it('AC-5 can use a table a later migration adds, with no new grant', async () => {
    await owner.query('CREATE TABLE m7_05_probe (id serial PRIMARY KEY, label text NOT NULL)');

    await app.query("INSERT INTO m7_05_probe (label) VALUES ('new table')");
    const read = await app.query('SELECT label FROM m7_05_probe');

    expect(read.rows).toEqual([{ label: 'new table' }]);
  });
});
