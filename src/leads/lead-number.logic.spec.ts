import { formatLeadNumber, leadNumberPeriod, leadNumberSearchText } from './lead-number.logic.js';

describe('lead number logic (pure)', () => {
  it('AC-1 formats TV YYMM.serial from the Pakistan month', () => {
    expect(formatLeadNumber('2611', 58)).toBe('TV 2611.58');
    expect(formatLeadNumber('2612', 1)).toBe('TV 2612.1');
  });

  it('AC-1 takes the year and month from Pakistan time (UTC+5)', () => {
    // 11:30 PM on November 30th in Pakistan is still November.
    expect(leadNumberPeriod(new Date('2026-11-30T18:30:00.000Z'))).toBe('2611');
    // 12:30 AM on December 1st in Pakistan is December, though UTC is still November.
    expect(leadNumberPeriod(new Date('2026-11-30T19:30:00.000Z'))).toBe('2612');
    // New Year in Pakistan.
    expect(leadNumberPeriod(new Date('2026-12-31T19:00:00.000Z'))).toBe('2701');
    expect(leadNumberPeriod(new Date('2027-03-05T08:00:00.000Z'))).toBe('2703');
  });

  it('AC-5 reads a lead number from a search in any written form', () => {
    expect(leadNumberSearchText('TV 2611.58')).toBe('2611.58');
    expect(leadNumberSearchText('tv2611.58')).toBe('2611.58');
    expect(leadNumberSearchText('  Tv 2611.58 ')).toBe('2611.58');
    expect(leadNumberSearchText('2611.58')).toBe('2611.58');
    expect(leadNumberSearchText('2611')).toBe('2611');
  });

  it('AC-5 ignores searches that cannot be part of a lead number', () => {
    expect(leadNumberSearchText('Ayesha')).toBeNull();
    expect(leadNumberSearchText('TV')).toBeNull();
    expect(leadNumberSearchText('.')).toBeNull();
    expect(leadNumberSearchText('ayesha@example.com')).toBeNull();
    expect(leadNumberSearchText('+92 300 1234567')).toBeNull();
  });
});
