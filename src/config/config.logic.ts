import { z } from 'zod';
import {
  NODE_ENV_VALUES,
  type AppConfig,
  type ConfigIssue,
  type ConfigMode,
  type EnvSource,
  type NodeEnv,
  type ParseEnvOptions,
} from './config.types.js';

export type { AppConfig } from './config.types.js';

export const DEFAULT_PORT = 4000;
export const TEST_DATABASE_SUFFIX = '_test';

/**
 * The export tool sets this before the app module is loaded. An explicit flag
 * replaces the old `npm_lifecycle_event` heuristic: a script name must never be
 * able to relax validation in the running app.
 */
export const OPENAPI_EXPORT_ENV = 'OPENAPI_EXPORT';

/** Which config rules apply, decided only by the explicit export flag. */
export function resolveConfigMode(env: EnvSource): ConfigMode {
  return env[OPENAPI_EXPORT_ENV] === 'true' ? 'openapi-export' : 'runtime';
}

const nodeEnvSchema = z.enum(NODE_ENV_VALUES);
const portSchema = z.coerce.number().int().min(1).max(65535);
const connectionStringSchema = z.string().refine(isPostgresConnectionString);

/** Which variables each mode and environment must have; keeps `parseEnv` easy to read. */
type Requirements = {
  databaseRequired: boolean;
  testDatabaseRequired: boolean;
};

/**
 * Thrown when the environment is missing something or holds a bad value. The
 * message lists variable names and reasons only, never the values themselves.
 */
export class ConfigValidationError extends Error {
  readonly issues: ConfigIssue[];

  constructor(issues: ConfigIssue[]) {
    super(formatIssues(issues));
    this.name = 'ConfigValidationError';
    this.issues = issues;
  }
}

export function formatIssues(issues: ConfigIssue[]): string {
  const lines = issues.map((issue) => `- ${issue.name}: ${issue.reason}`);
  return ['Invalid environment configuration:', ...lines].join('\n');
}

function isPostgresConnectionString(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'postgresql:' || protocol === 'postgres:';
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

function resolveRequirements(mode: ConfigMode, nodeEnv: NodeEnv): Requirements {
  if (mode !== 'runtime') {
    return { databaseRequired: false, testDatabaseRequired: false };
  }
  if (nodeEnv === 'test') {
    return { databaseRequired: false, testDatabaseRequired: true };
  }
  return { databaseRequired: true, testDatabaseRequired: false };
}

function readString(env: EnvSource, name: string): string | undefined {
  const value = env[name];
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function readNodeEnv(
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

function readPort(env: EnvSource, issues: ConfigIssue[]): number | undefined {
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

function readConnectionString(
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

function readTestDatabaseUrl(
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

function readCorsOrigins(env: EnvSource, issues: ConfigIssue[], required: boolean): string[] {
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

/**
 * Validate a raw environment into `AppConfig`. Pure: it only looks at the
 * object it is handed, so it is quick to test and never touches `process.env`.
 */
export function parseEnv(env: EnvSource, options: ParseEnvOptions = {}): AppConfig {
  const mode: ConfigMode = options.mode ?? 'runtime';
  const issues: ConfigIssue[] = [];

  const nodeEnv = readNodeEnv(env, issues, mode === 'runtime');
  const port = readPort(env, issues);

  // An unknown NODE_ENV still gets the development rules so one run reports
  // every missing variable, not just the first.
  const requirements = resolveRequirements(mode, nodeEnv ?? 'development');

  const databaseUrl = readConnectionString(
    env,
    'DATABASE_URL',
    issues,
    requirements.databaseRequired,
  );
  const directUrl = readConnectionString(env, 'DIRECT_URL', issues, requirements.databaseRequired);
  const testDatabaseUrl = readTestDatabaseUrl(env, issues, requirements.testDatabaseRequired);
  const corsOrigins = readCorsOrigins(env, issues, requirements.databaseRequired);
  const turnstileSecretKey = readString(env, 'TURNSTILE_SECRET_KEY');

  if (nodeEnv === undefined || port === undefined || issues.length > 0) {
    throw new ConfigValidationError(issues);
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    DATABASE_URL: databaseUrl,
    DIRECT_URL: directUrl,
    TEST_DATABASE_URL: testDatabaseUrl,
    CORS_ORIGINS: corsOrigins,
    TURNSTILE_SECRET_KEY: turnstileSecretKey,
  };
}
