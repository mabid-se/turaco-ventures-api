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

export function readPrivateStorageEnv(env: EnvSource, issues: ConfigIssue[]): PrivateStorageEnv {
  const values: PrivateStorageEnv = {};
  for (const name of PRIVATE_STORAGE_ENV_NAMES) {
    const value = readString(env, name);
    if (value !== undefined) values[name] = value;
  }
  if (Object.keys(values).length === 0) return {};

  for (const name of PRIVATE_STORAGE_ENV_NAMES) {
    if (values[name] === undefined) {
      const reason = 'required (set all three private storage settings or none)';
      issues.push({ name, reason });
    }
  }
  // Anyone can open a file in the photo bucket.
  const bucket = values.PRIVATE_STORAGE_BUCKET;
  if (bucket !== undefined && bucket === readString(env, 'STORAGE_BUCKET')) {
    issues.push({ name: 'PRIVATE_STORAGE_BUCKET', reason: 'must not be the public photo bucket' });
  }
  return values;
}
