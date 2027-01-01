import 'dotenv/config';
import { inject } from 'vitest';
import { requireTestDatabaseUrl } from '../helpers/test-db-guard.js';
import { groupDatabaseUrl } from '../helpers/test-groups.js';

/**
 * Runs before every e2e test file. Each worker gets the database of its own
 * group (M9-13), so files that run at the same time never share one. It stops the whole run unless
 * `TEST_DATABASE_URL` points at a database whose name ends with `_test`, so no
 * HTTP test can ever reach the development database.
 */
process.env.TEST_DATABASE_URL = groupDatabaseUrl(
  inject('testDatabaseUrls'),
  process.env.VITEST_POOL_ID,
);
requireTestDatabaseUrl(process.env);

// Deterministic CORS origin for the HTTP tests: the config module reads the
// environment once, when `AppModule` is imported, so this must run first.
process.env.CORS_ORIGINS = 'http://localhost:3000';

// Deterministic Better Auth settings. The OAuth values are fake: the auth
// tests only need the providers enabled so they can build an authorization URL,
// never a real Google or Facebook round trip.
process.env.BETTER_AUTH_SECRET = 'test-better-auth-secret-at-least-32-characters';
process.env.BETTER_AUTH_URL = 'http://localhost:4000';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';
process.env.FACEBOOK_CLIENT_ID = 'test-facebook-client-id';
process.env.FACEBOOK_CLIENT_SECRET = 'test-facebook-client-secret';

// The shared secret the website's proxy sends with the visitor's IP (M2-12).
export const TEST_WEB_PROXY_SECRET = 'test-web-proxy-secret-at-least-32-characters';
process.env.WEB_PROXY_SECRET = TEST_WEB_PROXY_SECRET;

// No test ever asks the real private bucket for the owner's signature (M9-11).
// An empty value counts as not set, and wins over the local `.env`.
process.env.PRIVATE_STORAGE_BUCKET = '';
process.env.PRIVATE_STORAGE_ACCESS_KEY_ID = '';
process.env.PRIVATE_STORAGE_SECRET_ACCESS_KEY = '';

// Nor the real private receipts bucket (M9-09).
process.env.RECEIPTS_STORAGE_BUCKET = '';
process.env.RECEIPTS_STORAGE_ACCESS_KEY_ID = '';
process.env.RECEIPTS_STORAGE_SECRET_ACCESS_KEY = '';

// No test ever reaches the company's real Google Contacts (M9-03).
process.env.GOOGLE_CONTACTS_CLIENT_ID = '';
process.env.GOOGLE_CONTACTS_CLIENT_SECRET = '';
process.env.GOOGLE_CONTACTS_REFRESH_TOKEN = '';
