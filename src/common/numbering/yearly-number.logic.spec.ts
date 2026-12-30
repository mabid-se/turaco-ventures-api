import { formatYearlyNumber, pakistanYear } from './yearly-number.logic.js';

describe('yearly numbers (M9-02 AC-5)', () => {
  it('takes the year from Pakistan time (UTC+5)', () => {
    expect(pakistanYear(new Date('2026-12-31T18:59:59.000Z'))).toBe('2026');
    expect(pakistanYear(new Date('2026-12-31T19:00:00.000Z'))).toBe('2027');
  });

  it('writes the prefix, the year and at least four digits', () => {
    expect(formatYearlyNumber('TR', '2026', 1)).toBe('TR-2026-0001');
    expect(formatYearlyNumber('BR', '2026', 12345)).toBe('BR-2026-12345');
  });
});
