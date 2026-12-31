import { readCorsOrigins } from './config.cors.js';
import {
  readAuthEnv,
  readConnectionString,
  readMonitoringEnv,
  readNodeEnv,
  readPort,
  readString,
  readTestDatabaseUrl,
  readWebProxySecret,
  readWebUrl,
  type ConfigRequirements,
} from './config.readers.js';
import { readGoogleContactsEnv } from './config.google-contacts.js';
import { readPrivateStorageEnv, readReceiptsStorageEnv } from './config.private-storage.js';
import { readStorageEnv } from './config.storage.js';
import type {
  AppConfig,
  ConfigIssue,
  ConfigMode,
  EnvSource,
  NodeEnv,
  ParseEnvOptions,
} from './config.types.js';

export { DEFAULT_PORT, hasTestDatabaseName, TEST_DATABASE_SUFFIX } from './config.readers.js';
export type { AppConfig } from './config.types.js';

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

function resolveRequirements(mode: ConfigMode, nodeEnv: NodeEnv): ConfigRequirements {
  if (mode !== 'runtime') {
    return {
      databaseRequired: false,
      testDatabaseRequired: false,
      authRequired: false,
      integrationsRequired: false,
      webUrlRequired: false,
    };
  }
  if (nodeEnv === 'test') {
    return {
      databaseRequired: false,
      testDatabaseRequired: true,
      authRequired: false,
      integrationsRequired: false,
      webUrlRequired: false,
    };
  }
  return {
    databaseRequired: true,
    testDatabaseRequired: false,
    authRequired: true,
    integrationsRequired: nodeEnv === 'production',
    webUrlRequired: nodeEnv === 'production',
  };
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
  const auth = readAuthEnv(env, issues, requirements);

  const databaseUrl = readConnectionString(
    env,
    'DATABASE_URL',
    issues,
    requirements.databaseRequired,
  );
  const directUrl = readConnectionString(env, 'DIRECT_URL', issues, requirements.databaseRequired);
  const testDatabaseUrl = readTestDatabaseUrl(env, issues, requirements.testDatabaseRequired);
  const corsOrigins = readCorsOrigins(
    env,
    issues,
    requirements.databaseRequired,
    nodeEnv === 'production',
  );
  const webUrl = readWebUrl(env, issues, requirements.webUrlRequired);
  const turnstileSecretKey = readString(env, 'TURNSTILE_SECRET_KEY');
  const webProxySecret = readWebProxySecret(env, issues, requirements.integrationsRequired);
  const storage = readStorageEnv(env, issues, requirements.integrationsRequired);
  const privateStorage = readPrivateStorageEnv(env, issues);
  const receiptsStorage = readReceiptsStorageEnv(env, issues);
  const googleContacts = readGoogleContactsEnv(env, issues);
  const monitoring = readMonitoringEnv(env, issues);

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
    WEB_URL: webUrl,
    TURNSTILE_SECRET_KEY: turnstileSecretKey,
    WEB_PROXY_SECRET: webProxySecret,
    ...auth,
    ...storage,
    ...privateStorage,
    ...receiptsStorage,
    ...googleContacts,
    ...monitoring,
  };
}
