import { describe, expect, it } from 'vitest';
import {
  checkRatePeriod,
  findRateClash,
  mergeRatePeriod,
  RATE_BOTH_DATES_MESSAGE,
  RATE_DATE_FORMAT_MESSAGE,
  RATE_DATE_ORDER_MESSAGE,
} from './rate-periods.logic.js';

const ALWAYS = { validFrom: null, validTo: null };
const SUMMER = { id: 'summer', validFrom: '2026-06-01', validTo: '2026-08-31' };

describe('rate period rule', () => {
  it('accepts both dates or neither, and refuses only one date', () => {
    expect(checkRatePeriod(ALWAYS)).toBeNull();
    expect(checkRatePeriod({ validFrom: '2026-06-01', validTo: '2026-08-31' })).toBeNull();
    expect(checkRatePeriod({ validFrom: '2026-06-01', validTo: null })).toEqual({
      field: 'validTo',
      message: RATE_BOTH_DATES_MESSAGE,
    });
    expect(checkRatePeriod({ validFrom: null, validTo: '2026-08-31' })).toEqual({
      field: 'validFrom',
      message: RATE_BOTH_DATES_MESSAGE,
    });
  });

  it('allows a one-day range and refuses an end before the start', () => {
    expect(checkRatePeriod({ validFrom: '2026-06-01', validTo: '2026-06-01' })).toBeNull();
    expect(checkRatePeriod({ validFrom: '2026-06-02', validTo: '2026-06-01' })).toEqual({
      field: 'validTo',
      message: RATE_DATE_ORDER_MESSAGE,
    });
  });

  it('refuses a day that is not on the calendar', () => {
    expect(checkRatePeriod({ validFrom: '2026-02-30', validTo: '2026-03-10' })).toEqual({
      field: 'validFrom',
      message: RATE_DATE_FORMAT_MESSAGE,
    });
    expect(checkRatePeriod({ validFrom: '2026-02-01', validTo: '2026-13-01' })).toEqual({
      field: 'validTo',
      message: RATE_DATE_FORMAT_MESSAGE,
    });
  });

  it('refuses a second always-valid rate', () => {
    expect(findRateClash(ALWAYS, [{ id: 'base', ...ALWAYS }])).toEqual({ kind: 'always-valid' });
  });

  it('refuses a range that shares a day with another range, both ends included', () => {
    for (const period of [
      { validFrom: '2026-08-31', validTo: '2026-09-15' },
      { validFrom: '2026-05-01', validTo: '2026-06-01' },
      { validFrom: '2026-07-01', validTo: '2026-07-02' },
      { validFrom: '2026-01-01', validTo: '2026-12-31' },
    ]) {
      expect(findRateClash(period, [SUMMER])).toEqual({
        kind: 'overlap',
        validFrom: '2026-06-01',
        validTo: '2026-08-31',
      });
    }
  });

  it('lets an always-valid rate sit next to dated ones and touching ranges pass', () => {
    expect(findRateClash(ALWAYS, [SUMMER])).toBeNull();
    expect(findRateClash(SUMMER, [{ id: 'base', ...ALWAYS }])).toBeNull();
    expect(findRateClash({ validFrom: '2026-09-01', validTo: '2026-09-30' }, [SUMMER])).toBeNull();
    expect(findRateClash({ validFrom: '2026-05-01', validTo: '2026-05-31' }, [SUMMER])).toBeNull();
  });

  it('skips the rate that is being changed', () => {
    expect(
      findRateClash({ validFrom: '2026-06-15', validTo: '2026-08-31' }, [SUMMER], 'summer'),
    ).toBeNull();
    expect(findRateClash(ALWAYS, [{ id: 'base', ...ALWAYS }], 'base')).toBeNull();
  });

  it('merges a partial change over the saved dates', () => {
    expect(mergeRatePeriod(SUMMER, { validTo: '2026-09-15' })).toEqual({
      validFrom: '2026-06-01',
      validTo: '2026-09-15',
    });
    expect(mergeRatePeriod(SUMMER, { validFrom: null, validTo: null })).toEqual(ALWAYS);
    expect(mergeRatePeriod(ALWAYS, {})).toEqual(ALWAYS);
  });
});
