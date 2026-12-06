import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';
import { coverage } from './vitest.coverage.js';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    coverage,
    include: ['**/*.e2e-spec.ts'],
    // Every file truncates the shared test database, so files must run one
    // after another. Tests inside a file already run sequentially.
    fileParallelism: false,
    // The guard in the setup file stops the run unless TEST_DATABASE_URL points
    // at a `_test` database. `NODE_ENV=test` makes the app read that variable.
    env: { NODE_ENV: 'test' },
    setupFiles: ['./test/setup/e2e.setup.ts'],
  },
});
