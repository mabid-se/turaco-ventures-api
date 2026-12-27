import { quotationTerms } from '../common/company/company.constants.js';
import {
  buildPublicQuote,
  isShareToken,
  quotationShareUrl,
  type PublicQuoteSource,
} from './public-quote.logic.js';

const WEB = 'https://turaco.example';
const publicQuote = (input: PublicQuoteSource, today: string) =>
  buildPublicQuote(input, today, WEB);

/** A saved row as the database gives it, with internal fields a careless copy would leak. */
function source(overrides: Partial<PublicQuoteSource> = {}): PublicQuoteSource {
  return {
    number: 'QT-2026-0004',
    status: 'sent',
    type: 'trip',
    validUntil: '2026-12-10',
    travelStartDate: '2027-07-05',
    sentAt: new Date('2026-12-01T20:30:00.000Z'),
    decidedAt: null,
    customerName: 'Ayesha Khan',
    notes: '  Breakfast included.  ',
    title: 'Naran in July',
    departureCity: 'Islamabad',
    adults: 3,
    children: 0,
    days: [
      {
        dayNumber: 0,
        title: 'Leave',
        details: '- Pickup',
        meals: ['dinner'],
        overnightPlace: null,
        travelTime: '8 hours',
      },
    ],
    inclusions: [{ kind: 'excluded', text: 'Lunches' }],
    items: [{ description: 'Hotel One: Deluxe' }],
    total: 100_000,
    ...overrides,
  };
}

const TODAY = '2026-12-02';

describe('M4-06 public quote view', () => {
  it('AC-4 public view has customer-facing fields', () => {
    expect(publicQuote(source(), TODAY)).toEqual({
      number: 'QT-2026-0004',
      status: 'sent',
      type: 'trip',
      // Sent at 20:30 UTC = 01:30 the next day in Pakistan.
      issuedOn: '2026-12-02',
      decidedOn: null,
      customerName: 'Ayesha Khan',
      travelStartDate: '2027-07-05',
      validUntil: '2026-12-10',
      title: 'Naran in July',
      departureCity: 'Islamabad',
      adults: 3,
      children: 0,
      startsNightBefore: true,
      days: [
        {
          dayNumber: 0,
          date: '2027-07-05',
          title: 'Leave',
          details: '- Pickup',
          meals: ['dinner'],
          overnightPlace: null,
          travelTime: '8 hours',
        },
      ],
      // No included line was written, so the service names stand in (M9-10 AC-8).
      inclusions: [
        { kind: 'included', text: 'Hotel One: Deluxe' },
        { kind: 'excluded', text: 'Lunches' },
      ],
      items: [{ description: 'Hotel One: Deluxe' }],
      total: 100_000,
      pricePerPerson: { amount: 33_333, isExact: false },
      notes: 'Breakfast included.',
      welcome: expect.stringContaining('Thank you for choosing Turaco Ventures.') as string,
      closing: expect.stringMatching(/We look forward[^]*\nTeam Turaco Ventures$/) as string,
      terms: quotationTerms(WEB),
    });
  });

  it('AC-4 a draft is issued today; empty notes are null', () => {
    const view = publicQuote(source({ status: 'draft', sentAt: null, notes: '  ' }), TODAY);
    expect(view.issuedOn).toBe(TODAY);
    expect(view.status).toBe('draft');
    expect(view.notes).toBeNull();
    expect(publicQuote(source({ notes: null }), TODAY).notes).toBeNull();
  });

  it('AC-8 a sent quotation past its date shows expired', () => {
    expect(publicQuote(source({ validUntil: '2026-12-01' }), TODAY).status).toBe('expired');
    expect(publicQuote(source({ validUntil: TODAY }), TODAY).status).toBe('sent');
  });

  it('AC-6 no cost, margin, vendor or contact data', () => {
    const leaky = {
      ...source(),
      subtotal: 106_000,
      discount: 6_000,
      costTotal: 77_777,
      margin: 18_000,
      leadId: 'lead-1',
      phone: '+923001234567',
      items: [
        { ...source().items[0], quantity: 7, unitPrice: 4_321, unitCost: 5_555, vendor: 'V One' },
      ],
    } as unknown as PublicQuoteSource;

    const text = JSON.stringify(publicQuote(leaky, TODAY));
    for (const hidden of [
      'costTotal',
      'unitCost',
      'margin',
      'lead',
      'phone',
      'vendor',
      '5555',
      '77777',
      'subtotal',
      'discount',
      'quantity',
      'unitPrice',
      '4321',
    ]) {
      expect(text).not.toContain(hidden);
    }
  });
});

describe('M9-10 customer content', () => {
  it('AC-6 no price a person with children or without adults', () => {
    expect(publicQuote(source({ children: 1 }), TODAY).pricePerPerson).toBeNull();
    expect(publicQuote(source({ adults: null }), TODAY).pricePerPerson).toBeNull();
    expect(publicQuote(source({ adults: 4 }), TODAY).pricePerPerson).toEqual({
      amount: 25_000,
      isExact: true,
    });
  });

  it('AC-8 an older quotation gets a title and no days', () => {
    const quote = publicQuote(source({ title: null, days: [] }), TODAY);
    expect(quote.title).toBe('Quotation QT-2026-0004');
    expect(quote.days).toEqual([]);
    expect(quote.startsNightBefore).toBe(false);
  });
});

describe('M4-14 decided day on the public quote', () => {
  // 20:00 UTC on November 16th is November 17th, 01:00 in Pakistan.
  const decidedAt = new Date('2026-11-16T20:00:00.000Z');

  it('AC-1 decidedOn for accepted and rejected', () => {
    for (const status of ['accepted', 'rejected'] as const) {
      expect(publicQuote(source({ status, decidedAt }), TODAY).decidedOn).toBe('2026-11-17');
    }
  });

  it('AC-2 null for draft, sent and expired, and when no decided time was kept', () => {
    for (const status of ['draft', 'sent', 'expired'] as const) {
      expect(publicQuote(source({ status, decidedAt }), TODAY).decidedOn).toBeNull();
    }
    expect(publicQuote(source({ status: 'accepted' }), TODAY).decidedOn).toBeNull();
  });
});

describe('M4-06 share link', () => {
  it('AC-1 the link is the web page /q/<token>', () => {
    expect(quotationShareUrl('https://turaco.example', 'abc_DEF-123')).toBe(
      'https://turaco.example/q/abc_DEF-123',
    );
  });

  it('AC-2 only 43 URL-safe characters look like a token', () => {
    expect(isShareToken('a'.repeat(43))).toBe(true);
    expect(isShareToken(`${'A'.repeat(20)}_-${'9'.repeat(21)}`)).toBe(true);
    for (const bad of [
      '',
      'a'.repeat(42),
      'a'.repeat(44),
      `${'a'.repeat(42)}=`,
      `${'a'.repeat(42)}/`,
    ]) {
      expect(isShareToken(bad)).toBe(false);
    }
  });
});
