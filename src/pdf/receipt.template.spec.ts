import { describe, expect, it } from 'vitest';
import { pdfPages } from '../../test/helpers/pdf-text.js';
import type { ReceiptPdfView } from '../payments/receipt.logic.js';
import { COMPANY } from '../common/company/company.constants.js';
import { defaultHeaderPhoto } from './header-photo.js';
import { unsignedStamp } from './receipt-stamp.js';
import { renderReceiptPdf } from './receipt.template.js';

function view(overrides: Partial<ReceiptPdfView> = {}): ReceiptPdfView {
  return {
    company: COMPANY,
    number: 'RC-2026-0021',
    title: '3 Days Naran Kaghan',
    paidOn: 'January 3rd, 2027',
    details: [
      { label: 'Paid by', value: 'Hamza Iqbal' },
      { label: 'Phone', value: '+923001234567' },
    ],
    amount: 'PKR 55,000',
    paidWith: ['Bank transfer', 'Reference TRX-000123'],
    payments: [
      {
        date: 'January 3rd, 2027',
        receiptNumber: 'RC-2026-0021',
        method: 'Bank transfer',
        amount: 'PKR 55,000',
      },
    ],
    totals: [{ label: 'Paid so far', value: 'PKR 55,000' }],
    included: ['Private Grand Cabin'],
    closing: ['Thank you.'],
    ...overrides,
  };
}

const render = (overrides: Partial<ReceiptPdfView> = {}) =>
  renderReceiptPdf(view(overrides), { photo: defaultHeaderPhoto(), stamp: unsignedStamp() });

/** How often the stamp is drawn: it is the only picture 800 dots wide. */
function stampPages(pdf: Buffer): number {
  return pdf.toString('latin1').split('/Width 800').length - 1;
}

describe('M9-11 receipt PDF layout', () => {
  it('a normal receipt is one page, in the order of the design', async () => {
    const pdf = await render();
    const pages = pdfPages(pdf);
    expect(pages).toHaveLength(1);
    let from = 0;
    for (const expected of [
      'Booking receipt',
      'RC-2026-0021',
      'Paid January 3rd, 2027',
      '3 Days Naran Kaghan',
      'Paid by',
      'Amount received',
      'PKR 55,000',
      'Bank transfer',
      'Payments so far',
      'Paid so far',
      'Included',
      'Private Grand Cabin',
      'Thank you.',
      'Page 1 of 1',
    ]) {
      const at = pages[0].indexOf(expected, from);
      expect({ expected, found: at >= from }).toEqual({ expected, found: true });
      from = at;
    }
    expect(stampPages(pdf)).toBe(1);
  });

  /** The spec's example: seven details, three payments and the sample's four included lines. */
  const TYPICAL: Partial<ReceiptPdfView> = {
    details: Array.from({ length: 7 }, (_, at) => ({ label: `Label ${at}`, value: 'Value' })),
    payments: Array.from({ length: 3 }, (_, at) => ({
      date: 'December 20th, 2026',
      receiptNumber: `RC-2026-000${at}`,
      method: 'Bank transfer',
      amount: 'PKR 40,000',
    })),
    totals: ['Trip total', 'Paid so far', 'Balance to pay'].map((label) => ({
      label,
      value: 'PKR 240,000',
    })),
    included: [
      'Private Toyota Grand Cabin; pick and drop from agreed points only',
      '3 breakfasts and 3 dinners',
      '3 rooms for 2 nights in Naran',
      'Jeep to Lake Saif-ul-Muluk',
    ],
    closing: ['Thank you.', 'This receipt needs no signature.', COMPANY.address],
  };

  it('a typical receipt fits on one page', async () => {
    expect(pdfPages(await render(TYPICAL))).toHaveLength(1);
  });

  it('a slightly longer one never leaves the stamp alone on page 2', async () => {
    for (const lines of [5, 6, 7, 8, 12, 25]) {
      const included = Array.from({ length: lines }, (_, line) => `item${line} is included`);
      const pages = pdfPages(await render({ ...TYPICAL, included }));
      expect(pages.at(-1)).toContain(`item${lines - 1} is`);
    }
  });

  it('AC-11 nothing is lost at any length', async () => {
    for (const lines of [0, 3, 12, 25, 40, 90]) {
      const included = Array.from({ length: lines }, (_, line) => `item${line} with words`);
      const payments = Array.from({ length: Math.max(1, lines) }, (_, line) => ({
        date: 'January 3rd, 2027',
        receiptNumber: `RC-2027-${1000 + line}`,
        method: 'Bank transfer',
        amount: `PKR ${line + 1},000`,
      }));
      const pdf = await render({ included, payments });
      const words = pdfPages(pdf).join(' ');
      for (const text of included) expect(words).toContain(text);
      for (const { receiptNumber } of payments) expect(words).toContain(receiptNumber);
      expect(words).toContain('Thank you.');
      expect(stampPages(pdf)).toBe(1);
    }
  });

  it('the longest words still make a PDF', async () => {
    const wide = 'W'.repeat(120);
    const pdf = await render({
      title: wide,
      details: Array.from({ length: 7 }, () => ({ label: 'Label', value: wide })),
      paidWith: ['Bank transfer', `Reference ${'W'.repeat(100)}`],
      included: [wide],
    });
    const letters = pdfPages(pdf).join('').replace(/[^W]/g, '');
    expect(letters.length).toBeGreaterThanOrEqual(120 + 7 * 120 + 100 + 120);
  });
});
