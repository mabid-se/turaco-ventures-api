import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import { coverageShortfalls, type CoverageSummary } from './coverage-floors.logic.js';

/**
 * Last step of `npm run test:coverage` (M7-03): reads the merged unit and HTTP
 * coverage summary and fails the run when a floor is not met, naming each file.
 */
const logger = new Logger('Coverage');
const root = process.cwd();
const summaryPath = join(root, 'coverage', 'coverage-summary.json');

if (!existsSync(summaryPath)) {
  logger.error('No coverage/coverage-summary.json found. Run npm run test:coverage.');
  process.exit(1);
}

const summary = JSON.parse(readFileSync(summaryPath, 'utf-8')) as CoverageSummary;
const shortfalls = coverageShortfalls(summary, root);

if (shortfalls.length > 0) {
  for (const message of shortfalls) {
    logger.error(message);
  }
  process.exit(1);
}

logger.log(
  `Coverage floors met (overall lines ${summary.total.lines.pct}%, branches ${summary.total.branches.pct}%).`,
);
