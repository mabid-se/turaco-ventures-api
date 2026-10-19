import 'dotenv/config';
import { requireTestDatabaseUrl } from '../helpers/test-db-guard.js';

/**
 * Runs before every e2e test file. It stops the whole run unless
 * `TEST_DATABASE_URL` points at a database whose name ends with `_test`, so no
 * HTTP test can ever reach the development database.
 */
requireTestDatabaseUrl(process.env);
