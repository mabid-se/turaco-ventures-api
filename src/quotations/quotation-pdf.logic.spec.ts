import { describe, expect, it } from 'vitest';
import { COMPANY, quotationTerms } from '../common/company/company.constants.js';
import {
  buildQuotationPdfView,
  quotationPdfFileName,
  type QuotationPdfSource,
} from './quotation-pdf.logic.js';

const WEB = 'https://turaco.example';

function day(dayNumber: number, title: string): QuotationPdfSource['days'][number] {
  return { dayNumber, title, details: '', meals: [], overnightPlace: null, travelTime: null };
}

/** A saved quotation with a plan: 10 adults and 2 children, PKR 480,000. */
function source(overrides: Partial<QuotationPdfSource> = {}): QuotationPdfSource {
  return {
    number: 'QT-2026-0001',
    status: 'sent',
    issuedAt: new Date('2026-05-11T20:30:00.000Z'),
    validUntil: '2026-05-19',
    travelStartDate: '2027-07-05',
    customerName: 'Ayesha Khan',
    title: '5-Day Family Tour',
    departureCity: 'Islamabad',
    adults: 10,
    children: 2,
    days: [
      {
        dayNumber: 1,
        title: 'Islamabad to Shogran',
        details: 'Drive through Balakot.\n\n- Tea stop\n-not a bullet\n  - Evening walk  ',
        meals: ['breakfast', 'dinner'],
        overnightPlace: 'Shogran',
        travelTime: 'About 7 hours',
      },
      day(2, 'Naran'),
    ],
    inclusions: [
      { kind: 'excluded', text: 'Lunches' },
      { kind: 'included', text: 'Private Coaster' },
    ],
    items: [{ description: 'Hotel One, Deluxe Room' }, { description: 'Coaster' }],
    total: 480_000,
    notes: null,
    ...overrides,
  };
}

const view = (overrides: Partial<QuotationPdfSource> = {}) =>
  buildQuotationPdfView(source(overrides), WEB);

describe('quotation PDF view (M4-05, M9-10)', () => {
  it('names the file by the quotation number', () => {
    expect(quotationPdfFileName('QT-2026-0001')).toBe('QT-2026-0001.pdf');
  });

  it('AC-4 has the company, title, issue date, welcome and closing words', () => {
    const result = view();
    expect(result.company).toEqual(COMPANY);
    expect(result.number).toBe('QT-2026-0001');
    expect(result.title).toBe('5-Day Family Tour');
    // 20:30 UTC on May 11th is already May 12th in Pakistan.
    expect(result.issuedOn).toBe('May 12th, 2026');
    expect(result.welcome).toContain('Thank you for choosing Turaco Ventures.');
    expect(result.closing).toContain('We look forward to travelling with you.');
    expect(result.signOff).toBe('Team Turaco Ventures');
  });

  it('AC-4 days have paragraphs, bullets and facts; lists are split', () => {
    const result = view();
    expect(result.days).toEqual([
      {
        number: '1',
        title: 'Islamabad to Shogran',
        date: 'July 5th, 2027',
        lines: [
          { bullet: false, text: 'Drive through Balakot.' },
          { bullet: true, text: 'Tea stop' },
          { bullet: false, text: '-not a bullet' },
          { bullet: true, text: 'Evening walk' },
        ],
        facts: [
          { label: 'Meals', value: 'Breakfast, dinner' },
          { label: 'Night in', value: 'Shogran' },
          { label: 'Travel', value: 'About 7 hours' },
        ],
      },
      { number: '2', title: 'Naran', date: 'July 6th, 2027', lines: [], facts: [] },
    ]);
    expect(result.included).toEqual(['Private Coaster']);
    expect(result.excluded).toEqual(['Lunches']);
  });

  it('AC-5 a Day 0 takes the start date; month ends roll over; no start date, no dates', () => {
    const dates = (overrides: Partial<QuotationPdfSource>) =>
      view(overrides).days.map((row) => row.date);
    expect(dates({ days: [day(0, 'Leave'), day(1, 'Arrive')] })).toEqual([
      'July 5th, 2027',
      'July 6th, 2027',
    ]);
    expect(dates({ travelStartDate: '2027-12-31' })).toEqual([
      'December 31st, 2027',
      'January 1st, 2028',
    ]);
    expect(dates({ travelStartDate: null })).toEqual([null, null]);
  });

  it('AC-6 the guest card shows every detail and leaves an empty one out', () => {
    expect(view().guestDetails).toEqual([
      { label: 'Guest', value: 'Ayesha Khan' },
      { label: 'Expected departure', value: 'July 5th, 2027' },
      { label: 'Departing from', value: 'Islamabad' },
      { label: 'Persons', value: '10 adults + 2 children' },
      { label: 'Valid until', value: 'May 19th, 2026' },
    ]);
    const labels = view({
      travelStartDate: null,
      departureCity: null,
      adults: null,
      children: null,
    }).guestDetails.map((detail) => detail.label);
    expect(labels).toEqual(['Guest', 'Valid until']);
  });

  it('AC-6 the total names the persons, with a price a person only without children', () => {
    const totalFor = (adults: number | null, children: number | null, total = 480_000) =>
      view({ adults, children, total }).totalFor;
    expect(view().total).toBe('PKR 480,000');
    expect(totalFor(10, 2)).toEqual(['for 10 adults', '+ 2 children']);
    expect(totalFor(12, 0)).toEqual(['PKR 40,000 a person', 'for 12 adults']);
    expect(totalFor(12, null)).toEqual(['PKR 40,000 a person', 'for 12 adults']);
    expect(totalFor(3, 0, 100_000)).toEqual(['about PKR 33,333 a person', 'for 3 adults']);
    expect(totalFor(1, 1)).toEqual(['for 1 adult', '+ 1 child']);
    expect(totalFor(null, 2)).toEqual(['for 2 children']);
    expect(totalFor(null, null)).toEqual([]);
  });

  it('AC-7 the cancellation line has the four steps and the last line links to /terms', () => {
    const { terms } = view();
    expect(terms.map((term) => term.text)).toEqual(quotationTerms(WEB));
    expect(terms).toHaveLength(6);
    expect(terms[0].text).toBe('Prices are valid until the date shown; after it they may change.');
    expect(terms[4].text).toBe(
      'If you cancel, we keep a share of the registration fee: 10% at 7 days or more before the trip; 30% at 3 to 6 days; 50% at less than 3 days but more than 24 hours; 100% at 24 hours or less, or if you do not show up.',
    );
    expect(terms[5]).toEqual({
      text: 'Full terms: turaco.example/terms. They are signed at the start of the trip.',
      link: { text: 'turaco.example/terms', url: 'https://turaco.example/terms' },
    });
    expect(terms.slice(0, 5).every((term) => term.link === null)).toBe(true);
  });

  it('AC-8 an older quotation: number as title, no days, service names as included', () => {
    const old = view({
      title: null,
      departureCity: null,
      adults: null,
      children: null,
      days: [],
      inclusions: [],
    });
    expect(old.title).toBe('Quotation QT-2026-0001');
    expect(old.days).toEqual([]);
    expect(old.included).toEqual(['Hotel One, Deluxe Room', 'Coaster']);
    expect(old.excluded).toEqual([]);
  });

  it('AC-8 service names also fill in when only "not included" lines were written', () => {
    const result = view({ inclusions: [{ kind: 'excluded', text: 'Lunches' }] });
    expect(result.included).toEqual(['Hotel One, Deluxe Room', 'Coaster']);
    expect(result.excluded).toEqual(['Lunches']);
  });

  it('AC-9 no service price, cost, vendor or contact data, even from a whole saved row', () => {
    const saved = {
      ...source({ inclusions: [] }),
      subtotal: 486_111,
      discount: 6_111,
      costTotal: 271_000,
      phone: '+923001234567',
      vendor: { name: 'Northern Lodges' },
      items: [{ description: 'Coaster', quantity: 5, unitPrice: 30_777, lineTotal: 153_885 }],
    } as unknown as QuotationPdfSource;

    const text = JSON.stringify(buildQuotationPdfView(saved, WEB));
    for (const hidden of [
      '486',
      '6,111',
      '271',
      '30,777',
      '30777',
      '153',
      '+923001234567',
      'Northern',
    ]) {
      expect(text).not.toContain(hidden);
    }
  });

  it('prints notes only when there are some', () => {
    expect(view({ notes: ' Breakfast included.\n- Tea ' }).notes).toEqual([
      { bullet: false, text: 'Breakfast included.' },
      { bullet: true, text: 'Tea' },
    ]);
    for (const empty of [null, '', '   ']) expect(view({ notes: empty }).notes).toEqual([]);
  });

  it('M4-05 AC-8 the shown status is printed, except sent', () => {
    const labels = (['draft', 'sent', 'accepted', 'rejected', 'expired'] as const).map(
      (status) => view({ status }).statusLabel,
    );
    expect(labels).toEqual(['Draft', null, 'Accepted', 'Rejected', 'Expired']);
  });
});
