/**
 * Shared config contracts. Types and the small constant lists live here so the
 * pure logic, the Nest wiring and the typed service all agree on one shape.
 */

export const NODE_ENV_VALUES = ['development', 'test', 'production'] as const;

export type NodeEnv = (typeof NODE_ENV_VALUES)[number];

/**
 * `runtime` is the normal app: development, test or production.
 * `openapi-export` is the build tool that renders the OpenAPI document and must
 * run without a database (see docs/PROGRESS.md, handled fully in M0-05).
 */
export type ConfigMode = 'runtime' | 'openapi-export';

/** Every environment value, as it arrives from the process or the `.env` file. */
export type EnvSource = Record<string, unknown>;

/** One problem with one variable. Never carries the value itself. */
export type ConfigIssue = {
  name: string;
  reason: string;
};

/** The validated configuration the rest of the app may depend on. */
export type AppConfig = {
  NODE_ENV: NodeEnv;
  PORT: number;
  DATABASE_URL?: string;
  DIRECT_URL?: string;
  TEST_DATABASE_URL?: string;
  CORS_ORIGINS: string[];
  WEB_URL: string;
  TURNSTILE_SECRET_KEY?: string;
  WEB_PROXY_SECRET?: string;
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
  STORAGE_ENDPOINT?: string;
  STORAGE_REGION?: string;
  STORAGE_BUCKET?: string;
  STORAGE_ACCESS_KEY_ID?: string;
  STORAGE_SECRET_ACCESS_KEY?: string;
  STORAGE_PUBLIC_URL?: string;
  PRIVATE_STORAGE_BUCKET?: string;
  PRIVATE_STORAGE_ACCESS_KEY_ID?: string;
  PRIVATE_STORAGE_SECRET_ACCESS_KEY?: string;
  RECEIPTS_STORAGE_BUCKET?: string;
  RECEIPTS_STORAGE_ACCESS_KEY_ID?: string;
  RECEIPTS_STORAGE_SECRET_ACCESS_KEY?: string;
  GOOGLE_CONTACTS_CLIENT_ID?: string;
  GOOGLE_CONTACTS_CLIENT_SECRET?: string;
  GOOGLE_CONTACTS_REFRESH_TOKEN?: string;
  SENTRY_DSN?: string;
  RENDER_GIT_COMMIT?: string;
};

export type ParseEnvOptions = {
  mode?: ConfigMode;
};
