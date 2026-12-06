import { formatDate } from './format-date.logic.js';

describe('formatDate (human-readable Pakistan dates)', () => {
  it.each([
    ['2026-05-01', 'May 1st, 2026'],
    ['2026-05-02', 'May 2nd, 2026'],
    ['2026-05-03', 'May 3rd, 2026'],
    ['2026-05-04', 'May 4th, 2026'],
    ['2026-05-11', 'May 11th, 2026'],
    ['2026-05-12', 'May 12th, 2026'],
    ['2026-05-13', 'May 13th, 2026'],
    ['2026-05-21', 'May 21st, 2026'],
    ['2026-05-22', 'May 22nd, 2026'],
    ['2026-05-23', 'May 23rd, 2026'],
    ['2026-05-31', 'May 31st, 2026'],
  ])('formats the date-only value %s as %s', (input, expected) => {
    expect(formatDate(input)).toBe(expected);
  });

  it('does not shift a date-only value', () => {
    expect(formatDate('2026-05-12')).toBe('May 12th, 2026');
  });

  it('moves a late UTC timestamp to the next Pakistan day', () => {
    expect(formatDate(new Date('2026-05-12T20:30:00.000Z'))).toBe('May 13th, 2026');
  });

  it('formats a timestamp string in Pakistan time', () => {
    expect(formatDate('2026-05-12T20:30:00.000Z')).toBe('May 13th, 2026');
  });

  it.each(['2026-13-01', '2026-00-10', '2026-05-00', '2026-05-32'])(
    'refuses the impossible date-only value %s',
    (input) => {
      expect(() => formatDate(input)).toThrow(RangeError);
    },
  );
});
