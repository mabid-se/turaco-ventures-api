import {
  MAX_PERIOD_MONTHS,
  pakistanMonth,
  periodMonths,
  resolvePeriod,
} from './insights-period.logic.js';

describe('dashboard insights period (pure)', () => {
  it('AC-1 with no dates the period is the current Pakistan month (Q3 A)', () => {
    expect(resolvePeriod({}, '2026-12-03')).toEqual({
      ok: true,
      period: { from: '2026-12-01', to: '2026-12-31' },
    });
    expect(resolvePeriod({}, '2028-02-10')).toEqual({
      ok: true,
      period: { from: '2028-02-01', to: '2028-02-29' },
    });
  });

  it('AC-1 keeps the dates sent', () => {
    expect(resolvePeriod({ from: '2026-11-01', to: '2026-11-30' }, '2026-12-03')).toEqual({
      ok: true,
      period: { from: '2026-11-01', to: '2026-11-30' },
    });
  });

  it('rejects a day that does not exist or is badly written', () => {
    expect(resolvePeriod({ from: '2026-13-01', to: '2026-12-01' }, '2026-12-03')).toEqual({
      ok: false,
      issues: [{ field: 'from', message: 'Must be a date like 2026-11-30' }],
    });
    expect(resolvePeriod({ from: '2026-11-01', to: '30-11-2026' }, '2026-12-03')).toEqual({
      ok: false,
      issues: [{ field: 'to', message: 'Must be a date like 2026-11-30' }],
    });
  });

  it('needs both dates or neither', () => {
    expect(resolvePeriod({ from: '2026-11-01' }, '2026-12-03')).toEqual({
      ok: false,
      issues: [{ field: 'to', message: 'Send both from and to, or neither' }],
    });
    expect(resolvePeriod({ to: '2026-11-01' }, '2026-12-03')).toEqual({
      ok: false,
      issues: [{ field: 'from', message: 'Send both from and to, or neither' }],
    });
  });

  it('from may not be after to', () => {
    expect(resolvePeriod({ from: '2026-11-02', to: '2026-11-01' }, '2026-12-03')).toEqual({
      ok: false,
      issues: [{ field: 'from', message: 'from must be on or before to' }],
    });
  });

  it('the period is at most 24 months', () => {
    expect(MAX_PERIOD_MONTHS).toBe(24);
    expect(resolvePeriod({ from: '2025-01-01', to: '2026-12-31' }, '2026-12-03').ok).toBe(true);
    expect(resolvePeriod({ from: '2024-12-31', to: '2026-12-01' }, '2026-12-03')).toEqual({
      ok: false,
      issues: [{ field: 'to', message: 'The period can be at most 24 months' }],
    });
  });

  it('periodMonths lists every month from the first to the last', () => {
    expect(periodMonths({ from: '2026-11-15', to: '2027-02-01' })).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(periodMonths({ from: '2026-11-01', to: '2026-11-30' })).toEqual(['2026-11']);
  });

  it('pakistanMonth uses Pakistan time (UTC+5)', () => {
    // 20:00 UTC on November 30th is already December 1st in Pakistan.
    expect(pakistanMonth(new Date('2026-11-30T20:00:00.000Z'))).toBe('2026-12');
    expect(pakistanMonth(new Date('2026-11-30T18:59:59.999Z'))).toBe('2026-11');
  });
});
