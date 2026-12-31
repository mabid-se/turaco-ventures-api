import { readString } from './config.readers.js';
import type { ConfigIssue, EnvSource } from './config.types.js';

/**
 * M9-11: the private bucket that holds the owner's signed stamp, with its own
 * read-only key. All three or none; without them receipts are unsigned. The
 * address and region are those of the photo storage: it is the same account.
 */
const PRIVATE_STORAGE_ENV_NAMES = [
  'PRIVATE_STORAGE_BUCKET',
  'PRIVATE_STORAGE_ACCESS_KEY_ID',
  'PRIVATE_STORAGE_SECRET_ACCESS_KEY',
] as const;

type PrivateStorageEnv = Partial<Record<(typeof PRIVATE_STORAGE_ENV_NAMES)[number], string>>;

/**
 * M9-09: the private bucket for expense receipts, with its own key that may read
 * and write. All three or none; without them receipts stay in the photo bucket.
 */
const RECEIPTS_STORAGE_ENV_NAMES = [
  'RECEIPTS_STORAGE_BUCKET',
  'RECEIPTS_STORAGE_ACCESS_KEY_ID',
  'RECEIPTS_STORAGE_SECRET_ACCESS_KEY',
] as const;

type ReceiptsStorageEnv = Partial<Record<(typeof RECEIPTS_STORAGE_ENV_NAMES)[number], string>>;

/** The set's values; a missing one of a started set is reported by name. */
function readSetOfThree<Name extends string>(
  env: EnvSource,
  issues: ConfigIssue[],
  names: readonly Name[],
  label: string,
): Partial<Record<Name, string>> {
  const values: Partial<Record<Name, string>> = {};
  for (const name of names) {
    const value = readString(env, name);
    if (value !== undefined) values[name] = value;
  }
  if (Object.keys(values).length === 0) return {};
  for (const name of names) {
    if (values[name] === undefined) {
      issues.push({ name, reason: `required (set all three ${label} settings or none)` });
    }
  }
  return values;
}

export function readPrivateStorageEnv(env: EnvSource, issues: ConfigIssue[]): PrivateStorageEnv {
  const values = readSetOfThree(env, issues, PRIVATE_STORAGE_ENV_NAMES, 'private storage');
  // Anyone can open a file in the photo bucket.
  const bucket = values.PRIVATE_STORAGE_BUCKET;
  if (bucket !== undefined && bucket === readString(env, 'STORAGE_BUCKET')) {
    issues.push({ name: 'PRIVATE_STORAGE_BUCKET', reason: 'must not be the public photo bucket' });
  }
  return values;
}

export function readReceiptsStorageEnv(env: EnvSource, issues: ConfigIssue[]): ReceiptsStorageEnv {
  const values = readSetOfThree(env, issues, RECEIPTS_STORAGE_ENV_NAMES, 'receipts storage');
  const taken = ['STORAGE_BUCKET', 'PRIVATE_STORAGE_BUCKET'].map((name) => readString(env, name));
  const bucket = values.RECEIPTS_STORAGE_BUCKET;
  if (bucket !== undefined && taken.includes(bucket)) {
    issues.push({ name: 'RECEIPTS_STORAGE_BUCKET', reason: 'must be a bucket of its own' });
  }
  return values;
}
