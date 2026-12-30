import { describe, expect, it } from 'vitest';
import { COMPANY } from '../common/company/company.constants.js';
import {
  buildReceiptPdfView,
  paidUpTo,
  paymentsUpTo,
  receiptFileName,
  UNSIGNED_NOTE,
  type ReceiptPdfSource,
} from './receipt.logic.js';

type Quotation = NonNullable<ReceiptPdfSource['quotation']>;

function quotation(overrides: Partial<Quotation> = {}): Quotation {
  return {
    number: 'QT-2026-0014',
    title: '3-Day Family Tour to Naran',
    adults: 8,
    children: 7,
    inclusions: [
      { kind: 'included', text: 'Private Grand Cabin' },
      { kind: 'excluded', text: 'Lunches' },
      { kind: 'included', text: '3 breakfasts and 3 dinners' },
    ],
    items: [{ description: 'Hotel One, Deluxe Room' }],
    lead: {
      leadNumber: 'TV 2612.21',
      profession: 'Entrepreneur',
      city: 'Lahore',
      phone: '+923001234567',
    },
    ...overrides,
  };
}

/** The spec's example: the third of three payments on a PKR 240,000 trip. */
function source(overrides: Partial<ReceiptPdfSource> = {}): ReceiptPdfSource {
  return {
    receiptNumber: 'RC-2026-0021',
    amount: 55_000,
    method: 'bank_transfer',
    // 20:30 UTC on January 2nd is already January 3rd in Pakistan.
    paidAt: new Date('2027-01-02T20:30:00.000Z'),
    reference: 'TRX-000123',
    customerName: 'Hamza Iqbal',
    tripTitle: '3 Days Naran Kaghan',
    startDate: '2027-06-12',
    endDate: '2027-06-14',
    expected: 240_000,
    paidSoFar: 100_000,
    peopleCount: 4,
    payments: [
      {
        receiptNumber: 'RC-2026-0009',
        paidAt: new Date('2026-12-20T06:00:00.000Z'),
        amount: 5_000,
        method: 'cash',
      },
      {
        receiptNumber: 'RC-2026-0015',
        paidAt: new Date('2026-12-28T06:00:00.000Z'),
        amount: 40_000,
        method: 'mobile_wallet',
      },
      {
        receiptNumber: 'RC-2026-0021',
        paidAt: new Date('2027-01-02T20:30:00.000Z'),
        amount: 55_000,
        method: 'bank_transfer',
      },
    ],
    quotation: quotation(),
    ...overrides,
  };
}

const view = (overrides: Partial<ReceiptPdfSource> = {}, isSigned = true) =>
  buildReceiptPdfView(source(overrides), isSigned);

describe('M9-11 receipt PDF view', () => {
  it('names the file by the receipt number', () => {
    expect(receiptFileName('RC-2026-0008')).toBe('RC-2026-0008.pdf');
  });

  it('AC-1 number, payment date and the trip name', () => {
    expect(view()).toMatchObject({
      company: COMPANY,
      number: 'RC-2026-0021',
      paidOn: 'January 3rd, 2027',
      title: '3 Days Naran Kaghan',
    });
  });

  it("AC-1 a run named only by its quotation number shows the quotation's title", () => {
    const named = { tripTitle: 'QT-2026-0014' };
    expect(view(named).title).toBe('3-Day Family Tour to Naran');
    expect(view({ ...named, quotation: quotation({ title: null }) }).title).toBe('QT-2026-0014');
    // Another quotation's number is a name somebody typed.
    expect(view({ tripTitle: 'QT-2026-0099' }).title).toBe('QT-2026-0099');
  });

  it('AC-2 customer and trip details', () => {
    expect(view().details).toEqual([
      { label: 'Paid by', value: 'Hamza Iqbal' },
      { label: 'Profession', value: 'Entrepreneur' },
      { label: 'City', value: 'Lahore' },
      { label: 'Phone', value: '+923001234567' },
      { label: 'Booking number', value: 'TV 2612.21' },
      { label: 'Trip dates', value: 'June 12th, 2027 to June 14th, 2027' },
      { label: 'Persons', value: '8 adults + 7 children' },
    ]);
  });

  it('AC-2 an empty detail is left out; unknown persons come from the run', () => {
    const lead = { leadNumber: 'TV 2612.21', profession: null, city: '  ', phone: '+92300' };
    const { details } = view({ quotation: quotation({ lead, adults: null, children: null }) });
    expect(details.map(({ label }) => label)).toEqual([
      'Paid by',
      'Phone',
      'Booking number',
      'Trip dates',
      'Persons',
    ]);
    expect(details.at(-1)?.value).toBe('4 persons');
  });

  it('AC-3 amount, method and reference; without a reference only the method', () => {
    expect(view()).toMatchObject({
      amount: 'PKR 55,000',
      paidWith: ['Bank transfer', 'Reference TRX-000123'],
    });
    for (const reference of [null, '  ']) {
      expect(view({ reference }).paidWith).toEqual(['Bank transfer']);
    }
    const words = (['cash', 'mobile_wallet', 'cheque', 'other'] as const).map(
      (method) => view({ method, reference: null }).paidWith[0],
    );
    expect(words).toEqual(['Cash', 'Mobile wallet', 'Cheque', 'Other']);
  });

  it('AC-4 lists the payments so far, then total, paid and balance', () => {
    expect(view().payments).toEqual([
      {
        date: 'December 20th, 2026',
        receiptNumber: 'RC-2026-0009',
        method: 'Cash',
        amount: 'PKR 5,000',
      },
      {
        date: 'December 28th, 2026',
        receiptNumber: 'RC-2026-0015',
        method: 'Mobile wallet',
        amount: 'PKR 40,000',
      },
      {
        date: 'January 3rd, 2027',
        receiptNumber: 'RC-2026-0021',
        method: 'Bank transfer',
        amount: 'PKR 55,000',
      },
    ]);
    expect(view().totals).toEqual([
      { label: 'Trip total', value: 'PKR 240,000' },
      { label: 'Paid so far', value: 'PKR 100,000' },
      { label: 'Balance to pay', value: 'PKR 140,000' },
    ]);
  });

  it('AC-4 paid in full or more shows "Fully paid"', () => {
    for (const paidSoFar of [240_000, 250_000]) {
      expect(view({ paidSoFar }).totals.at(-1)).toEqual({
        label: 'Balance to pay',
        value: 'Fully paid',
      });
    }
  });

  it('AC-5 the included lines of the quotation PDF, never the excluded ones', () => {
    expect(view().included).toEqual(['Private Grand Cabin', '3 breakfasts and 3 dinners']);
    // Without written lines the service names stand in, as on the quotation.
    expect(view({ quotation: quotation({ inclusions: [] }) }).included).toEqual([
      'Hotel One, Deluxe Room',
    ]);
  });

  it('AC-7, AC-8 only an unsigned receipt says that it needs no signature', () => {
    expect(view({}, true).closing).toEqual([
      'Thank you for travelling with Turaco Ventures.',
      COMPANY.address,
    ]);
    expect(UNSIGNED_NOTE).toBe('This receipt is generated by computer and needs no signature.');
    expect(view({}, false).closing).toEqual([
      'Thank you for travelling with Turaco Ventures.',
      UNSIGNED_NOTE,
      COMPANY.address,
    ]);
  });

  it('AC-10 a run without a quotation: no total, balance, contact or included list', () => {
    const scratch = view({ quotation: null, expected: null });
    expect(scratch.title).toBe('3 Days Naran Kaghan');
    expect(scratch.details).toEqual([
      { label: 'Paid by', value: 'Hamza Iqbal' },
      { label: 'Trip dates', value: 'June 12th, 2027 to June 14th, 2027' },
      { label: 'Persons', value: '4 persons' },
    ]);
    expect(scratch.totals).toEqual([{ label: 'Paid so far', value: 'PKR 100,000' }]);
    expect(scratch.included).toEqual([]);
    expect(view({ quotation: null, peopleCount: 1 }).details.at(-1)?.value).toBe('1 person');
  });

  it('never carries an email, note, cost or service price, even from a whole saved row', () => {
    const whole = {
      ...source({ quotation: quotation({ inclusions: [] }) }),
      note: 'Internal: collected by the guide',
      receivedBy: { name: 'Staff Person' },
    } as ReceiptPdfSource;
    Object.assign(whole.quotation as object, {
      costTotal: 171_000,
      items: [{ description: 'Coaster', unitPrice: 30_777, lineTotal: 61_554 }],
    });
    Object.assign(whole.quotation?.lead as object, { email: 'hamza@example.com' });

    const text = JSON.stringify(buildReceiptPdfView(whole, true));
    for (const hidden of ['Internal', 'Staff Person', '171', '30777', '61554', 'hamza@']) {
      expect(text).not.toContain(hidden);
    }
  });
});

describe('payments up to a receipt (M6-04 Q2 A, M9-11 AC-4)', () => {
  const at = (iso: string) => new Date(iso);
  const payments = [
    { receiptNumber: 'RC-2026-0008', paidAt: at('2026-05-12T06:00:00.000Z'), amount: 50_000 },
    { receiptNumber: 'RC-2026-0011', paidAt: at('2026-05-20T06:00:00.000Z'), amount: 30_000 },
    { receiptNumber: 'RC-2026-0005', paidAt: at('2026-05-01T06:00:00.000Z'), amount: 10_000 },
    // Same paidAt as RC-2026-0008: the lower receipt number counts first.
    { receiptNumber: 'RC-2026-0009', paidAt: at('2026-05-12T06:00:00.000Z'), amount: 5_000 },
  ];

  it('counts payments up to this one by paidAt, then receipt number', () => {
    expect(paidUpTo(payments[0], payments)).toBe(60_000);
    expect(paidUpTo(payments[3], payments)).toBe(65_000);
    expect(paidUpTo(payments[1], payments)).toBe(95_000);
    expect(paidUpTo(payments[2], payments)).toBe(10_000);
  });

  it('lists them oldest first, without the later ones', () => {
    const numbers = (index: number) =>
      paymentsUpTo(payments[index], payments).map((payment) => payment.receiptNumber);
    expect(numbers(2)).toEqual(['RC-2026-0005']);
    expect(numbers(1)).toEqual(['RC-2026-0005', 'RC-2026-0008', 'RC-2026-0009', 'RC-2026-0011']);
  });
});
