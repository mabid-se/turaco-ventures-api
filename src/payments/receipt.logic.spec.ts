import { describe, expect, it } from 'vitest';
import { COMPANY } from '../common/company/company.constants.js';
import {
  buildReceiptPdfView,
  paidUpTo,
  receiptFileName,
  type ReceiptSource,
} from './receipt.logic.js';

/** The spec's Hunza example: 50,000 of a 120,000 quotation, by bank transfer. */
function source(overrides: Partial<ReceiptSource> = {}): ReceiptSource {
  return {
    receiptNumber: 'RC-2026-0008',
    amount: 50_000,
    method: 'bank_transfer',
    // 20:30 UTC on May 11th is already May 12th in Pakistan.
    paidAt: new Date('2026-05-11T20:30:00.000Z'),
    reference: 'TRX-88213',
    customerName: 'Ayesha Khan',
    tripTitle: 'Hunza Valley',
    startDate: '2026-05-12',
    endDate: '2026-05-16',
    expected: 120_000,
    paidSoFar: 50_000,
    ...overrides,
  };
}

describe('receipt PDF view (M6-04)', () => {
  it('AC-1 names the file by the receipt number', () => {
    expect(receiptFileName('RC-2026-0008')).toBe('RC-2026-0008.pdf');
  });

  it('AC-2, AC-3 header, customer and trip block', () => {
    const view = buildReceiptPdfView(source());

    expect(view.company).toEqual(COMPANY);
    expect(view).toMatchObject({
      title: 'Payment receipt',
      receiptNumber: 'RC-2026-0008',
      paidOn: 'May 12th, 2026',
      customerName: 'Ayesha Khan',
      tripTitle: 'Hunza Valley',
      tripDates: 'May 12th, 2026 to May 16th, 2026',
    });
  });

  it('AC-4 amount, method word, optional reference', () => {
    expect(buildReceiptPdfView(source()).payment).toEqual([
      { label: 'Amount', value: 'PKR 50,000' },
      { label: 'Method', value: 'Bank transfer' },
      { label: 'Reference', value: 'TRX-88213' },
    ]);
    const words = (method: ReceiptSource['method']) =>
      buildReceiptPdfView(source({ method, reference: null })).payment;
    expect(words('cash')).toEqual([
      { label: 'Amount', value: 'PKR 50,000' },
      { label: 'Method', value: 'Cash' },
    ]);
    expect(words('mobile_wallet')[1].value).toBe('Mobile wallet');
    expect(words('cheque')[1].value).toBe('Cheque');
    expect(words('other')[1].value).toBe('Other');
    expect(buildReceiptPdfView(source({ reference: '  ' })).payment).toHaveLength(2);
  });

  it('AC-5 totals up to this receipt', () => {
    expect(buildReceiptPdfView(source()).totals).toEqual([
      { label: 'Trip total', value: 'PKR 120,000' },
      { label: 'Paid so far', value: 'PKR 50,000' },
      { label: 'Balance due', value: 'PKR 70,000' },
    ]);
  });

  it('AC-6 no quotation; overpaid or exact shows fully paid', () => {
    expect(buildReceiptPdfView(source({ expected: null })).totals).toEqual([
      { label: 'Paid so far', value: 'PKR 50,000' },
    ]);
    for (const paidSoFar of [120_000, 130_000]) {
      expect(buildReceiptPdfView(source({ paidSoFar })).totals).toEqual([
        { label: 'Trip total', value: 'PKR 120,000' },
        { label: 'Paid so far', value: `PKR ${paidSoFar.toLocaleString('en-US')}` },
        { label: 'Balance due', value: 'Fully paid' },
      ]);
    }
  });

  it('AC-7 the view has no note, cost or contact fields', () => {
    const view = buildReceiptPdfView(source());
    expect(Object.keys(view).sort()).toEqual(
      [
        'company',
        'customerName',
        'paidOn',
        'payment',
        'receiptNumber',
        'title',
        'totals',
        'tripDates',
        'tripTitle',
      ].sort(),
    );
  });
});

describe('paid so far at a receipt (M6-04 Q2 A)', () => {
  const at = (iso: string) => new Date(iso);
  const payments = [
    { receiptNumber: 'RC-2026-0008', paidAt: at('2026-05-12T06:00:00.000Z'), amount: 50_000 },
    { receiptNumber: 'RC-2026-0011', paidAt: at('2026-05-20T06:00:00.000Z'), amount: 30_000 },
    { receiptNumber: 'RC-2026-0005', paidAt: at('2026-05-01T06:00:00.000Z'), amount: 10_000 },
    // Same paidAt as RC-2026-0008: the lower receipt number counts first.
    { receiptNumber: 'RC-2026-0009', paidAt: at('2026-05-12T06:00:00.000Z'), amount: 5_000 },
  ];

  it('AC-5 counts payments up to this one by paidAt, then receipt number', () => {
    expect(paidUpTo(payments[0], payments)).toBe(60_000);
    expect(paidUpTo(payments[3], payments)).toBe(65_000);
    expect(paidUpTo(payments[1], payments)).toBe(95_000);
    expect(paidUpTo(payments[2], payments)).toBe(10_000);
  });
});
