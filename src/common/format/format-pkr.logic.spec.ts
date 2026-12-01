import { describe, expect, it } from 'vitest';
import { formatPkr } from './format-pkr.logic.js';

describe('formatPkr (whole rupees for documents)', () => {
  it.each([
    [0, 'PKR 0'],
    [500, 'PKR 500'],
    [12_500, 'PKR 12,500'],
    [330_000, 'PKR 330,000'],
    [1_250_000, 'PKR 1,250,000'],
  ])('%i reads as %s', (amount, expected) => {
    expect(formatPkr(amount)).toBe(expected);
  });

  it('refuses an amount that is not a whole number of rupees', () => {
    expect(() => formatPkr(12.5)).toThrow(RangeError);
  });
});
