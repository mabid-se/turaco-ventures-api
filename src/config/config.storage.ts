import { readString } from './config.readers.js';
import type { ConfigIssue, EnvSource } from './config.types.js';

/**
 * The six storage settings for image uploads (spec M3-07). They come as a set:
 * all six or none. None is allowed outside production, where the upload route
 * then answers 503; production refuses to start without them.
 */
export const STORAGE_ENV_NAMES = [
  'STORAGE_ENDPOINT',
  'STORAGE_REGION',
  'STORAGE_BUCKET',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
  'STORAGE_PUBLIC_URL',
] as const;

export type StorageEnvName = (typeof STORAGE_ENV_NAMES)[number];
export type StorageEnv = Partial<Record<StorageEnvName, string>>;

const HTTPS_SETTINGS: readonly StorageEnvName[] = ['STORAGE_ENDPOINT', 'STORAGE_PUBLIC_URL'];
const PARTIAL_REASON = 'required (set all six storage settings or none)';

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function readAll(env: EnvSource): StorageEnv {
  const values: StorageEnv = {};
  for (const name of STORAGE_ENV_NAMES) {
    const value = readString(env, name);
    if (value !== undefined) {
      values[name] = value;
    }
  }
  return values;
}

/** Report missing and badly formed settings; values are never put in a reason. */
function collectIssues(values: StorageEnv, required: boolean): ConfigIssue[] {
  const isPartial = Object.keys(values).length > 0;
  if (!isPartial && !required) {
    return [];
  }
  const missingReason = isPartial ? PARTIAL_REASON : 'required';
  const issues: ConfigIssue[] = STORAGE_ENV_NAMES.filter((name) => values[name] === undefined).map(
    (name) => ({ name, reason: missingReason }),
  );
  for (const name of HTTPS_SETTINGS) {
    const value = values[name];
    if (value !== undefined && !isHttpsUrl(value)) {
      issues.push({ name, reason: 'must be a valid https URL' });
    }
  }
  return issues;
}

export function readStorageEnv(
  env: EnvSource,
  issues: ConfigIssue[],
  required: boolean,
): StorageEnv {
  const values = readAll(env);
  const found = collectIssues(values, required);
  if (found.length > 0) {
    issues.push(...found);
    return {};
  }
  if (values.STORAGE_PUBLIC_URL !== undefined) {
    values.STORAGE_PUBLIC_URL = values.STORAGE_PUBLIC_URL.replace(/\/+$/, '');
  }
  return values;
}
