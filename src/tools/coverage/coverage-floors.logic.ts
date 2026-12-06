/**
 * Coverage floors (STANDARDS rule 11, M7-03 AC-2): every `*.logic.ts` file
 * keeps 90% of its lines and branches covered, and the whole of `src` keeps
 * 80%. Pure on purpose: the CLI reads the file, this decides.
 */

type Metric = { pct: number };

export type FileCoverage = {
  lines: Metric;
  statements: Metric;
  functions: Metric;
  branches: Metric;
};

/** The shape of Vitest's `coverage/coverage-summary.json`. */
export type CoverageSummary = { total: FileCoverage } & Record<string, FileCoverage>;

export const LOGIC_FLOOR = 90;
export const OVERALL_FLOOR = 80;
const METRICS = ['lines', 'branches'] as const;

function toPosix(path: string): string {
  return path.replaceAll('\\', '/');
}

function relativeTo(root: string, file: string): string {
  const prefix = `${toPosix(root).replace(/\/$/, '')}/`;
  const posix = toPosix(file);
  return posix.startsWith(prefix) ? posix.slice(prefix.length) : posix;
}

function under(label: string, coverage: FileCoverage, floor: number): string[] {
  return METRICS.filter((metric) => coverage[metric].pct < floor).map(
    (metric) => `${label}: ${metric} ${coverage[metric].pct}% is under the ${floor}% floor`,
  );
}

/** One message per file or total under its floor; empty when all floors are met. */
export function coverageShortfalls(summary: CoverageSummary, root: string): string[] {
  const overall = under('Overall', summary.total, OVERALL_FLOOR);
  const logic = Object.entries(summary)
    .filter(([file]) => file !== 'total' && file.endsWith('.logic.ts'))
    .map(([file, coverage]) => ({ file: relativeTo(root, file), coverage }))
    .sort((a, b) => a.file.localeCompare(b.file))
    .flatMap(({ file, coverage }) => under(file, coverage, LOGIC_FLOOR));
  return [...logic, ...overall];
}
