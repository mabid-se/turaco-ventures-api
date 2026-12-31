import {
  buildTripRunsReport,
  resolveReportRange,
  type ReportRunInput,
} from './trip-runs-report.logic.js';

const RANGE = { from: '2027-01-01', to: '2027-01-31' };

function run(overrides: Partial<ReportRunInput>): ReportRunInput {
  return {
    id: 'run-1',
    number: 'TR-2027-0001',
    title: 'Hunza Valley',
    status: 'ongoing',
    startDate: '2027-01-05',
    endDate: '2027-01-09',
    customerName: 'Ayesha Khan',
    expected: null,
    received: 0,
    spent: 0,
    ...overrides,
  };
}

const FUEL = { id: 'c-fuel', name: 'Fuel', isActive: true };
const STAY = { id: 'c-stay', name: 'Accommodation', isActive: true };
const TIPS = { id: 'c-tips', name: 'Tips', isActive: false };

describe('resolveReportRange (M6-06 AC-9)', () => {
  it('accepts a range up to 366 days, both ends included', () => {
    expect(resolveReportRange(RANGE)).toEqual({ ok: true, range: RANGE });
    expect(resolveReportRange({ from: '2028-01-01', to: '2028-12-31' }).ok).toBe(true);
    expect(resolveReportRange({ from: '2027-01-05', to: '2027-01-05' }).ok).toBe(true);
  });

  it('refuses a day that does not exist', () => {
    expect(resolveReportRange({ from: '2027-02-30', to: '2027-03-01' })).toEqual({
      ok: false,
      issues: [{ field: 'from', message: 'must be a date like 2026-05-12' }],
    });
    expect(resolveReportRange({ from: '2027-01-01', to: '2027-13-01' })).toMatchObject({
      ok: false,
      issues: [{ field: 'to' }],
    });
  });

  it('refuses to before from', () => {
    expect(resolveReportRange({ from: '2027-02-01', to: '2027-01-31' })).toEqual({
      ok: false,
      issues: [{ field: 'to', message: 'to must be on or after from' }],
    });
  });

  it('refuses more than 366 days', () => {
    expect(resolveReportRange({ from: '2027-01-01', to: '2028-01-02' })).toEqual({
      ok: false,
      issues: [{ field: 'to', message: 'The range can be at most 366 days' }],
    });
  });
});

describe('buildTripRunsReport (M6-06)', () => {
  it('AC-2 row figures: balance due and both profits', () => {
    const report = buildTripRunsReport({
      range: RANGE,
      runs: [run({ expected: 120_000, received: 80_000, spent: 35_000 })],
      categorySpend: [],
    });

    expect(report.data[0]).toEqual({
      id: 'run-1',
      number: 'TR-2027-0001',
      title: 'Hunza Valley',
      status: 'ongoing',
      startDate: '2027-01-05',
      endDate: '2027-01-09',
      customerName: 'Ayesha Khan',
      expected: 120_000,
      received: 80_000,
      balanceDue: 40_000,
      spent: 35_000,
      profit: 45_000,
      expectedProfit: 85_000,
    });
  });

  it('AC-3 totals; quotation-only sums', () => {
    const report = buildTripRunsReport({
      range: RANGE,
      runs: [
        run({ id: 'a', expected: 120_000, received: 80_000, spent: 35_000 }),
        run({ id: 'b', expected: null, received: 10_000, spent: 22_000 }),
        run({ id: 'c', expected: 50_000, received: 50_000, spent: 20_000 }),
      ],
      categorySpend: [],
    });

    expect(report.data[1]).toMatchObject({
      balanceDue: null,
      expectedProfit: null,
      profit: -12_000,
    });
    expect(report.totals).toEqual({
      runCount: 3,
      expected: 170_000,
      received: 140_000,
      balanceDue: 40_000,
      spent: 77_000,
      profit: 63_000,
      expectedProfit: 115_000,
    });
  });

  it('AC-4 range spend by category, highest first then by name', () => {
    const report = buildTripRunsReport({
      range: RANGE,
      runs: [run({ spent: 43_000 })],
      categorySpend: [
        { category: TIPS, amount: 15_000, count: 3 },
        { category: FUEL, amount: 28_000, count: 2 },
        { category: STAY, amount: 15_000, count: 1 },
      ],
    });

    expect(report.spentByCategory).toEqual([
      { category: FUEL, amount: 28_000, count: 2 },
      { category: STAY, amount: 15_000, count: 1 },
      { category: TIPS, amount: 15_000, count: 3 },
    ]);
  });

  it('AC-6 empty range: no rows, zero totals', () => {
    expect(buildTripRunsReport({ range: RANGE, runs: [], categorySpend: [] })).toEqual({
      from: '2027-01-01',
      to: '2027-01-31',
      data: [],
      totals: {
        runCount: 0,
        expected: 0,
        received: 0,
        balanceDue: 0,
        spent: 0,
        profit: 0,
        expectedProfit: 0,
      },
      spentByCategory: [],
    });
  });
});
