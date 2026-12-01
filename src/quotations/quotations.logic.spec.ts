import { describe, expect, it } from 'vitest';
import {
  checkValidUntil,
  defaultValidUntil,
  formatQuotationNumber,
  leadStatusAfterQuotation,
  pricedLineCount,
  quotationCreatedNote,
  quotationNumberYear,
  totalsForLines,
  VALID_UNTIL_PAST_MESSAGE,
} from './quotations.logic.js';

describe('quotation numbers (Q1 A)', () => {
  it('uses the Pakistan year, so a UTC New Year evening already counts as next year', () => {
    expect(quotationNumberYear(new Date('2026-06-01T10:00:00.000Z'))).toBe('2026');
    expect(quotationNumberYear(new Date('2026-12-31T19:30:00.000Z'))).toBe('2027');
    expect(quotationNumberYear(new Date('2026-12-31T18:59:59.000Z'))).toBe('2026');
  });

  it('formats QT-YYYY-#### with four digits, growing past 9999', () => {
    expect(formatQuotationNumber('2026', 1)).toBe('QT-2026-0001');
    expect(formatQuotationNumber('2026', 42)).toBe('QT-2026-0042');
    expect(formatQuotationNumber('2026', 12345)).toBe('QT-2026-12345');
  });

  it('writes the creation note with the number', () => {
    expect(quotationCreatedNote('QT-2026-0001')).toBe('Quotation QT-2026-0001 created');
  });
});

describe('lead status after a quotation (AC-4)', () => {
  it('moves new and in_discussion to quoted', () => {
    expect(leadStatusAfterQuotation('new')).toBe('quoted');
    expect(leadStatusAfterQuotation('in_discussion')).toBe('quoted');
  });

  it('keeps every other status', () => {
    for (const status of [
      'quoted',
      'postponed',
      'confirmed',
      'no_response',
      'not_interested',
      'cancelled',
      'invalid',
    ] as const) {
      expect(leadStatusAfterQuotation(status)).toBe(status);
    }
  });
});

describe('validity (Q3 A)', () => {
  it('defaults to 7 days after the creation day, across a month end', () => {
    expect(defaultValidUntil('2026-12-01')).toBe('2026-12-08');
    expect(defaultValidUntil('2026-12-28')).toBe('2027-01-04');
  });

  it('accepts today or later and refuses an earlier day', () => {
    expect(checkValidUntil('2026-12-01', '2026-12-01')).toBeNull();
    expect(checkValidUntil('2026-12-20', '2026-12-01')).toBeNull();
    expect(checkValidUntil('2026-11-30', '2026-12-01')).toEqual({
      field: 'validUntil',
      message: VALID_UNTIL_PAST_MESSAGE,
    });
    expect(VALID_UNTIL_PAST_MESSAGE).toBe('Choose today or a later date');
  });
});

describe('priced lines per sent line (M4-02 AC-12)', () => {
  it('is two only for a trip with a child price and children', () => {
    expect(pricedLineCount({ kind: 'trip', children: 2, childUnitPrice: 30_000 })).toBe(2);
    expect(pricedLineCount({ kind: 'trip', children: 0, childUnitPrice: 30_000 })).toBe(1);
    expect(pricedLineCount({ kind: 'trip', children: 2 })).toBe(1);
    expect(pricedLineCount({ kind: 'hotel' })).toBe(1);
    expect(pricedLineCount({ kind: 'extra' })).toBe(1);
  });
});

describe('totals for saved lines (a change without new lines)', () => {
  const lines = [
    { quantity: 12, lineTotal: 96_000, unitCost: 6_000 },
    { quantity: 5, lineTotal: 150_000, unitCost: 25_000 },
  ];

  it('keeps the line totals and applies the new discount', () => {
    expect(totalsForLines(lines, 6_000)).toEqual({
      ok: true,
      totals: {
        subtotal: 246_000,
        discount: 6_000,
        total: 240_000,
        costTotal: 197_000,
        margin: 43_000,
      },
    });
  });

  it('gives no cost or margin when a line has no cost', () => {
    const result = totalsForLines(
      [...lines, { quantity: 1, lineTotal: 10_000, unitCost: null }],
      0,
    );
    expect(result).toMatchObject({ ok: true, totals: { costTotal: null, margin: null } });
  });

  it('refuses a discount above the subtotal', () => {
    expect(totalsForLines(lines, 300_000)).toEqual({
      ok: false,
      issue: { field: 'discount', message: 'The discount cannot be more than the subtotal' },
    });
  });
});
