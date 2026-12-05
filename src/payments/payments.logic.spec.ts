import {
  PAYMENT_METHODS,
  formatReceiptNumber,
  isPaidAtInFuture,
  paymentTotals,
  receiptNumberYear,
} from './payments.logic.js';

describe('M6-03 payment rules', () => {
  it('AC-1 the five payment methods', () => {
    expect([...PAYMENT_METHODS]).toEqual([
      'cash',
      'bank_transfer',
      'mobile_wallet',
      'cheque',
      'other',
    ]);
  });

  it('AC-2 formats RC-YYYY-#### and the Pakistan year', () => {
    expect(formatReceiptNumber('2026', 1)).toBe('RC-2026-0001');
    expect(formatReceiptNumber('2026', 8)).toBe('RC-2026-0008');
    expect(formatReceiptNumber('2026', 12345)).toBe('RC-2026-12345');

    // 7 PM UTC on December 31st is already January 1st in Pakistan.
    expect(receiptNumberYear(new Date('2026-12-31T18:59:59.999Z'))).toBe('2026');
    expect(receiptNumberYear(new Date('2026-12-31T19:00:00.000Z'))).toBe('2027');
  });

  it('AC-5 totals and balance due', () => {
    expect(paymentTotals(120_000, [50_000, 30_000])).toEqual({
      expected: 120_000,
      received: 80_000,
      balanceDue: 40_000,
    });
    expect(paymentTotals(120_000, [])).toEqual({
      expected: 120_000,
      received: 0,
      balanceDue: 120_000,
    });
    // Overpaid: the balance goes below zero and is shown as it is.
    expect(paymentTotals(100_000, [60_000, 50_000]).balanceDue).toBe(-10_000);
  });

  it('AC-6 a run without a quotation has no expected amount or balance', () => {
    expect(paymentTotals(null, [50_000, 30_000])).toEqual({
      expected: null,
      received: 80_000,
      balanceDue: null,
    });
  });

  it('paidAt may be up to 5 minutes ahead of the server clock', () => {
    const now = new Date('2026-12-05T10:00:00.000Z');
    expect(isPaidAtInFuture(new Date('2026-12-05T10:05:00.000Z'), now)).toBe(false);
    expect(isPaidAtInFuture(new Date('2026-12-05T10:05:00.001Z'), now)).toBe(true);
    expect(isPaidAtInFuture(new Date('2026-12-01T10:00:00.000Z'), now)).toBe(false);
  });
});
