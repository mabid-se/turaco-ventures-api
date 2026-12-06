import { coverageShortfalls, type CoverageSummary } from './coverage-floors.logic.js';

const ROOT = 'C:/repo';

function entry(lines: number, branches: number) {
  return {
    lines: { pct: lines },
    statements: { pct: lines },
    functions: { pct: lines },
    branches: { pct: branches },
  };
}

function summary(files: Record<string, ReturnType<typeof entry>>, total = entry(95, 95)) {
  return { total, ...files } as CoverageSummary;
}

describe('coverageShortfalls (M7-03 AC-2)', () => {
  it('returns nothing when every floor is met', () => {
    const result = coverageShortfalls(
      summary({
        'C:/repo/src/a/a.logic.ts': entry(90, 90),
        'C:/repo/src/a/a.service.ts': entry(10, 10),
      }),
      ROOT,
    );

    expect(result).toEqual([]);
  });

  it('names a logic file under 90% of lines or branches, with a repo-relative path', () => {
    const result = coverageShortfalls(
      summary({
        'C:\\repo\\src\\booking-requests\\booking-status.logic.ts': entry(63.63, 25),
        'C:/repo/src/hotels/hotels.logic.ts': entry(100, 86.36),
      }),
      ROOT,
    );

    expect(result).toEqual([
      'src/booking-requests/booking-status.logic.ts: lines 63.63% is under the 90% floor',
      'src/booking-requests/booking-status.logic.ts: branches 25% is under the 90% floor',
      'src/hotels/hotels.logic.ts: branches 86.36% is under the 90% floor',
    ]);
  });

  it('names the overall total under 80% of lines or branches', () => {
    const result = coverageShortfalls(summary({}, entry(79.9, 70)), ROOT);

    expect(result).toEqual([
      'Overall: lines 79.9% is under the 80% floor',
      'Overall: branches 70% is under the 80% floor',
    ]);
  });

  it('does not hold other files to the logic floor', () => {
    const result = coverageShortfalls(
      summary({ 'C:/repo/src/hotels/hotels.service.ts': entry(40, 30) }),
      ROOT,
    );

    expect(result).toEqual([]);
  });

  it('keeps a path outside the root as it is', () => {
    const result = coverageShortfalls(summary({ 'D:/other/x.logic.ts': entry(50, 100) }), ROOT);

    expect(result).toEqual(['D:/other/x.logic.ts: lines 50% is under the 90% floor']);
  });
});
