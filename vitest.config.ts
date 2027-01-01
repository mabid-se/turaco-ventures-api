import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';
import { coverage } from './vitest.coverage.js';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`.
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    coverage,
    include: ['**/*.spec.ts'],
    // Coverage makes the PDF tests about five times slower, so Vitest's own limit
    // (5 seconds) failed good tests (M9-13).
    testTimeout: 30_000,
  },
});
