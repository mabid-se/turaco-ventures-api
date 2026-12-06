import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { Logger } from '@nestjs/common';
import {
  backupFileName,
  backupsToDelete,
  compareRowCounts,
  requireSettings,
  type RowCounts,
} from './backup.logic.js';
import { BackupStore } from './backup-storage.js';
import { countRows } from './row-counts.js';

/**
 * Steps of the nightly backup job (M7-02), run by .github/workflows/backup.yml
 * after `npm run build`: `node dist/tools/backup/backup.js <step> [argument]`.
 * The dump and the restore themselves use Postgres' own tools in the workflow.
 * Logs hold names and numbers only, never a connection string or a row.
 */
const logger = new Logger('Backup');

const STORE_SETTINGS = [
  'BACKUP_STORAGE_ENDPOINT',
  'BACKUP_STORAGE_BUCKET',
  'BACKUP_STORAGE_ACCESS_KEY_ID',
  'BACKUP_STORAGE_SECRET_ACCESS_KEY',
] as const;

function store(): BackupStore {
  const env = requireSettings(process.env, STORE_SETTINGS);
  return new BackupStore({
    endpoint: env.BACKUP_STORAGE_ENDPOINT,
    bucket: env.BACKUP_STORAGE_BUCKET,
    accessKeyId: env.BACKUP_STORAGE_ACCESS_KEY_ID,
    secretAccessKey: env.BACKUP_STORAGE_SECRET_ACCESS_KEY,
  });
}

/** Prints the file name for this run (AC-1). */
function name(): void {
  process.stdout.write(`${backupFileName(new Date())}\n`);
}

/** Counts production's rows just before the dump and saves them to a file. */
async function count(outFile: string): Promise<void> {
  const { BACKUP_DATABASE_URL } = requireSettings(process.env, ['BACKUP_DATABASE_URL']);
  const counts = await countRows(BACKUP_DATABASE_URL);
  writeFileSync(outFile, JSON.stringify(counts, null, 2));
  logger.log(`Production: ${Object.keys(counts).length} tables counted`);
}

async function upload(file: string): Promise<void> {
  const key = await store().upload(file);
  logger.log(`Uploaded ${key} (${statSync(file).size} bytes)`);
}

/** Compares the restored copy with production's counts (AC-4). */
async function check(countsFile: string): Promise<void> {
  const { RESTORE_DATABASE_URL } = requireSettings(process.env, ['RESTORE_DATABASE_URL']);
  const before = JSON.parse(readFileSync(countsFile, 'utf8')) as RowCounts;
  const after = await countRows(RESTORE_DATABASE_URL);
  for (const table of Object.keys(before).sort()) {
    logger.log(`${table}: production ${before[table]}, restored ${after[table] ?? 'missing'}`);
  }
  const problems = compareRowCounts(before, after);
  if (problems.length > 0) {
    throw new Error(`Row check failed:\n${problems.join('\n')}`);
  }
  logger.log(`Row check passed for ${Object.keys(before).length} tables`);
}

/** Applies the keep policy (AC-5); runs only after every check passed (AC-6). */
async function prune(newFile: string): Promise<void> {
  const backups = store();
  const names = await backups.list();
  const doomed = backupsToDelete({ names, newName: basename(newFile), now: new Date() });
  for (const doomedName of doomed) {
    await backups.remove(doomedName);
    logger.log(`Deleted ${doomedName}`);
  }
  logger.log(`Kept ${names.length - doomed.length} files, deleted ${doomed.length}`);
}

const STEPS: Record<string, (argument: string) => void | Promise<void>> = {
  name,
  count,
  upload,
  check,
  prune,
};

async function run(): Promise<void> {
  const [step = '', argument = ''] = process.argv.slice(2);
  const action = STEPS[step];
  if (action === undefined || (step !== 'name' && argument === '')) {
    throw new Error(
      'Usage: backup.js name | count <file> | upload <file> | check <file> | prune <file>',
    );
  }
  await action(argument);
}

run().catch((error: unknown) => {
  // Never print the environment or a connection string.
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
