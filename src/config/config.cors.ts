import { readString } from './config.readers.js';
import type { ConfigIssue, EnvSource } from './config.types.js';

/**
 * The website origins allowed to call the API with cookies. Production takes
 * only `https://` origins, so a `*` or a plain `http://` address cannot slip in
 * (M7-05 AC-3). The value itself is never printed.
 */
export function readCorsOrigins(
  env: EnvSource,
  issues: ConfigIssue[],
  required: boolean,
  httpsOnly = false,
): string[] {
  const raw = readString(env, 'CORS_ORIGINS');
  if (raw === undefined) {
    if (required) {
      issues.push({ name: 'CORS_ORIGINS', reason: 'required (comma-separated list of origins)' });
    }
    return [];
  }

  const origins = raw.split(',').map((origin) => origin.trim());
  if (origins.some((origin) => origin.length === 0)) {
    const reason = 'must be a comma-separated list of non-empty origins';
    issues.push({ name: 'CORS_ORIGINS', reason });
    return [];
  }
  if (httpsOnly && origins.some((origin) => !origin.startsWith('https://'))) {
    const reason = 'in production every origin must start with https://';
    issues.push({ name: 'CORS_ORIGINS', reason });
    return [];
  }
  return origins;
}
