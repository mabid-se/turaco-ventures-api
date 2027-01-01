import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';
import { loadTestGroups } from './test/helpers/load-test-groups.js';
import { coverage } from './vitest.coverage.js';

const groups = loadTestGroups().urls.length;

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    coverage,
    include: ['**/*.e2e-spec.ts'],
    // Every file empties the database it runs on, so only as many files run at
    // once as there are databases (M9-13). Tests inside a file run in order.
    fileParallelism: groups > 1,
    maxWorkers: groups,
    // Loading the app is slow on a busy computer. Vitest's own limits (10 and 5
    // seconds) failed good tests there.
    hookTimeout: 60_000,
    testTimeout: 30_000,
    // Creates and migrates those databases before the first test.
    globalSetup: ['./test/setup/e2e.global-setup.ts'],
    // `NODE_ENV=test` makes the app read TEST_DATABASE_URL, which the setup file
    // points at the worker's own `_test` database.
    env: { NODE_ENV: 'test' },
    setupFiles: ['./test/setup/e2e.setup.ts'],
  },
});
