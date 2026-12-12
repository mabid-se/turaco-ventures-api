import { z } from 'zod';
import { NODE_ENV_VALUES, type ConfigIssue, type EnvSource, type NodeEnv } from './config.types.js';

export const DEFAULT_PORT = 4000;
export const TEST_DATABASE_SUFFIX = '_test';
export const DEFAULT_WEB_URL = 'http://localhost:3000';

const nodeEnvSchema = z.enum(NODE_ENV_VALUES);
const portSchema = z.coerce.number().int().min(1).max(65535);
const connectionStringSchema = z.string().refine(isPostgresConnectionString);

/** Which variables each mode and environment must have. */
export type ConfigRequirements = {
  databaseRequired: boolean;
  testDatabaseRequired: boolean;
  authRequired: boolean;
  integrationsRequired: boolean;
  webUrlRequired: boolean;
};

export type AuthEnv = {
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL?: string;
  GMAIL_CLIENT_ID?: string;
  GMAIL_CLIENT_SECRET?: string;
  GMAIL_REFRESH_TOKEN?: string;
  EMAIL_FROM?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  FACEBOOK_CLIENT_ID?: string;
  FACEBOOK_CLIENT_SECRET?: string;
};

function isPostgresConnectionString(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'postgresql:' || protocol === 'postgres:';
  } catch {
    return false;
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

/** True when the connection string points at a database whose name ends in `_test`. */
export function hasTestDatabaseName(connectionString: string): boolean {
  try {
    const name = new URL(connectionString).pathname.replace(/^\//, '');
    return name.endsWith(TEST_DATABASE_SUFFIX);
  } catch {
    return false;
  }
}

export function readString(env: EnvSource, name: string): string | undefined {
  const value = env[name];
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

export function readNodeEnv(
  env: EnvSource,
  issues: ConfigIssue[],
  required: boolean,
): NodeEnv | undefined {
  const raw = readString(env, 'NODE_ENV');
  if (raw === undefined) {
    if (required) {
      issues.push({ name: 'NODE_ENV', reason: `required (${NODE_ENV_VALUES.join(' | ')})` });
      return undefined;
    }
    return 'development';
  }

  const parsed = nodeEnvSchema.safeParse(raw);
  if (!parsed.success) {
    issues.push({ name: 'NODE_ENV', reason: `must be one of ${NODE_ENV_VALUES.join(', ')}` });
    return undefined;
  }
  return parsed.data;
}

export function readPort(env: EnvSource, issues: ConfigIssue[]): number | undefined {
  const raw = readString(env, 'PORT');
  if (raw === undefined) {
    return DEFAULT_PORT;
  }

  const parsed = portSchema.safeParse(raw);
  if (!parsed.success) {
    issues.push({ name: 'PORT', reason: 'must be an integer between 1 and 65535' });
    return undefined;
  }
  return parsed.data;
}

export function readConnectionString(
  env: EnvSource,
  name: string,
  issues: ConfigIssue[],
  required: boolean,
): string | undefined {
  const raw = readString(env, name);
  if (raw === undefined) {
    if (required) {
      issues.push({ name, reason: 'required' });
    }
    return undefined;
  }

  const parsed = connectionStringSchema.safeParse(raw);
  if (!parsed.success) {
    issues.push({ name, reason: 'must be a valid connection string' });
    return undefined;
  }
  return parsed.data;
}

export function readTestDatabaseUrl(
  env: EnvSource,
  issues: ConfigIssue[],
  required: boolean,
): string | undefined {
  const value = readConnectionString(env, 'TEST_DATABASE_URL', issues, required);
  if (value === undefined) {
    return undefined;
  }
  if (!hasTestDatabaseName(value)) {
    const reason = `database name must end with "${TEST_DATABASE_SUFFIX}"`;
    issues.push({ name: 'TEST_DATABASE_URL', reason });
    return undefined;
  }
  return value;
}

export function readCorsOrigins(
  env: EnvSource,
  issues: ConfigIssue[],
  required: boolean,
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
  return origins;
}

function readRequiredString(
  env: EnvSource,
  name: string,
  issues: ConfigIssue[],
  required: boolean,
): string | undefined {
  const value = readString(env, name);
  if (value === undefined && required) {
    issues.push({ name, reason: 'required' });
  }
  return value;
}

function readHttpUrl(
  env: EnvSource,
  name: string,
  issues: ConfigIssue[],
  required: boolean,
): string | undefined {
  const value = readRequiredString(env, name, issues, required);
  if (value === undefined) {
    return undefined;
  }
  if (!isHttpUrl(value)) {
    issues.push({ name, reason: 'must be a valid http(s) URL' });
    return undefined;
  }
  return value;
}

/**
 * The website's public origin, used to build invite links (and later quotation
 * and receipt links). Optional outside production, where it defaults to the
 * local web dev server; a trailing slash is removed so links never double up.
 */
export function readWebUrl(env: EnvSource, issues: ConfigIssue[], required: boolean): string {
  const value = readHttpUrl(env, 'WEB_URL', issues, required);
  if (value === undefined) {
    return DEFAULT_WEB_URL;
  }
  return value.replace(/\/+$/, '');
}

export const MIN_WEB_PROXY_SECRET_LENGTH = 32;

/**
 * The secret the website's proxy sends with the visitor's IP (spec M2-12).
 * Required in production so the per-visitor rate limits cannot silently turn
 * off; long enough that it cannot be guessed. The value is never reported.
 */
export function readWebProxySecret(
  env: EnvSource,
  issues: ConfigIssue[],
  required: boolean,
): string | undefined {
  const value = readRequiredString(env, 'WEB_PROXY_SECRET', issues, required);
  if (value !== undefined && value.length < MIN_WEB_PROXY_SECRET_LENGTH) {
    const reason = `must be at least ${MIN_WEB_PROXY_SECRET_LENGTH} characters`;
    issues.push({ name: 'WEB_PROXY_SECRET', reason });
    return undefined;
  }
  return value;
}

/**
 * Better Auth's secret and base URL are required wherever the app runs, while
 * the email and OAuth provider credentials are required only in production.
 * Development can therefore boot without sending real email or enabling OAuth.
 */
export function readAuthEnv(
  env: EnvSource,
  issues: ConfigIssue[],
  requirements: ConfigRequirements,
): AuthEnv {
  const integrationRequired = requirements.integrationsRequired;
  return {
    BETTER_AUTH_SECRET: readRequiredString(
      env,
      'BETTER_AUTH_SECRET',
      issues,
      requirements.authRequired,
    ),
    BETTER_AUTH_URL: readHttpUrl(env, 'BETTER_AUTH_URL', issues, requirements.authRequired),
    GMAIL_CLIENT_ID: readRequiredString(env, 'GMAIL_CLIENT_ID', issues, integrationRequired),
    GMAIL_CLIENT_SECRET: readRequiredString(
      env,
      'GMAIL_CLIENT_SECRET',
      issues,
      integrationRequired,
    ),
    GMAIL_REFRESH_TOKEN: readRequiredString(
      env,
      'GMAIL_REFRESH_TOKEN',
      issues,
      integrationRequired,
    ),
    EMAIL_FROM: readRequiredString(env, 'EMAIL_FROM', issues, integrationRequired),
    GOOGLE_CLIENT_ID: readRequiredString(env, 'GOOGLE_CLIENT_ID', issues, integrationRequired),
    GOOGLE_CLIENT_SECRET: readRequiredString(
      env,
      'GOOGLE_CLIENT_SECRET',
      issues,
      integrationRequired,
    ),
    FACEBOOK_CLIENT_ID: readRequiredString(env, 'FACEBOOK_CLIENT_ID', issues, integrationRequired),
    FACEBOOK_CLIENT_SECRET: readRequiredString(
      env,
      'FACEBOOK_CLIENT_SECRET',
      issues,
      integrationRequired,
    ),
  };
}

/**
 * Error reporting (M7-04). Both are optional: no DSN means reporting is off.
 * `RENDER_GIT_COMMIT` is set by Render and becomes the report's release.
 */
export function readMonitoringEnv(
  env: EnvSource,
  issues: ConfigIssue[],
): { SENTRY_DSN?: string; RENDER_GIT_COMMIT?: string } {
  const dsn = readString(env, 'SENTRY_DSN');
  if (dsn !== undefined && !dsn.startsWith('https://')) {
    issues.push({ name: 'SENTRY_DSN', reason: 'must be an https:// address' });
  }
  return { SENTRY_DSN: dsn, RENDER_GIT_COMMIT: readString(env, 'RENDER_GIT_COMMIT') };
}
