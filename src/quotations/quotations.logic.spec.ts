import { describe, expect, it } from 'vitest';
import {
  checkStatusChange,
  checkValidUntil,
  defaultValidUntil,
  DRAFT_PAST_VALIDITY_MESSAGE,
  formatQuotationNumber,
  leadStatusAfterQuotation,
  pricedLineCount,
  quotationCreatedNote,
  quotationNumberYear,
  shownStatus,
  statusChangedNote,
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

describe('shown status (M4-04 AC-5, Q3 A)', () => {
  it('a sent quotation stays sent through its last valid day', () => {
    expect(shownStatus('sent', '2026-12-08', '2026-12-08')).toBe('sent');
  });

  it('a sent quotation shows expired from the next day', () => {
    expect(shownStatus('sent', '2026-12-08', '2026-12-09')).toBe('expired');
  });

  it('drafts and final statuses never change by date', () => {
    for (const status of ['draft', 'accepted', 'rejected', 'expired'] as const) {
      expect(shownStatus(status, '2026-12-01', '2026-12-31')).toBe(status);
    }
  });
});

describe('status changes (M4-04 AC-1 to AC-4, AC-7)', () => {
  const today = '2026-12-05';
  const check = (
    from: Parameters<typeof checkStatusChange>[0]['from'],
    to: 'sent' | 'accepted' | 'rejected',
    validUntil = '2026-12-10',
  ) => checkStatusChange({ from, to, validUntil, today });

  it('allows draft to sent, and sent to accepted or rejected', () => {
    expect(check('draft', 'sent')).toBeNull();
    expect(check('draft', 'sent', today)).toBeNull();
    expect(check('sent', 'accepted')).toBeNull();
    expect(check('sent', 'rejected')).toBeNull();
  });

  it('refuses sending a draft whose validity date has passed (AC-4)', () => {
    expect(check('draft', 'sent', '2026-12-04')).toBe(DRAFT_PAST_VALIDITY_MESSAGE);
  });

  it('refuses every other change with the from and to statuses (AC-3, AC-7)', () => {
    expect(check('draft', 'accepted')).toBe('A draft quotation cannot be marked accepted');
    expect(check('draft', 'rejected')).toBe('A draft quotation cannot be marked rejected');
    expect(check('sent', 'sent')).toBe('A sent quotation cannot be marked sent');
    expect(check('accepted', 'rejected')).toBe('An accepted quotation cannot be marked rejected');
    expect(check('rejected', 'accepted')).toBe('A rejected quotation cannot be marked accepted');
    expect(check('expired', 'accepted')).toBe('An expired quotation cannot be marked accepted');
  });

  it('writes the lead note with the number and the new status (AC-8)', () => {
    expect(statusChangedNote('QT-2026-0001', 'sent')).toBe('Quotation QT-2026-0001 marked as sent');
  });
});
