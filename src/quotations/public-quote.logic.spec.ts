import { QUOTATION_TERMS } from '../common/company/company.constants.js';
import {
  buildPublicQuote,
  isShareToken,
  quotationShareUrl,
  type PublicQuoteSource,
} from './public-quote.logic.js';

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
    items: [
      { description: 'Hotel One: Deluxe', quantity: 12, unitPrice: 8_000, lineTotal: 96_000 },
    ],
    subtotal: 96_000,
    discount: 6_000,
    total: 90_000,
    ...overrides,
  };
}

const TODAY = '2026-12-02';

describe('M4-06 public quote view', () => {
  it('AC-4 public view has customer-facing fields', () => {
    expect(buildPublicQuote(source(), TODAY)).toEqual({
      number: 'QT-2026-0004',
      status: 'sent',
      type: 'trip',
      // Sent at 20:30 UTC = 01:30 the next day in Pakistan.
      issuedOn: '2026-12-02',
      decidedOn: null,
      customerName: 'Ayesha Khan',
      travelStartDate: '2027-07-05',
      validUntil: '2026-12-10',
      items: [
        { description: 'Hotel One: Deluxe', quantity: 12, unitPrice: 8_000, lineTotal: 96_000 },
      ],
      subtotal: 96_000,
      discount: 6_000,
      total: 90_000,
      notes: 'Breakfast included.',
      terms: [...QUOTATION_TERMS],
    });
  });

  it('AC-4 a draft is issued today; empty notes are null', () => {
    const view = buildPublicQuote(source({ status: 'draft', sentAt: null, notes: '  ' }), TODAY);
    expect(view.issuedOn).toBe(TODAY);
    expect(view.status).toBe('draft');
    expect(view.notes).toBeNull();
    expect(buildPublicQuote(source({ notes: null }), TODAY).notes).toBeNull();
  });

  it('AC-8 a sent quotation past its date shows expired', () => {
    expect(buildPublicQuote(source({ validUntil: '2026-12-01' }), TODAY).status).toBe('expired');
    expect(buildPublicQuote(source({ validUntil: TODAY }), TODAY).status).toBe('sent');
  });

  it('AC-6 no cost, margin, vendor or contact data', () => {
    const leaky = {
      ...source(),
      costTotal: 77_777,
      margin: 18_000,
      leadId: 'lead-1',
      phone: '+923001234567',
      items: [{ ...source().items[0], unitCost: 5_555, vendor: 'Vendor One' }],
    } as unknown as PublicQuoteSource;

    const text = JSON.stringify(buildPublicQuote(leaky, TODAY));
    for (const hidden of ['cost', 'Cost', 'margin', 'lead', 'phone', 'vendor', '5555', '77777']) {
      expect(text).not.toContain(hidden);
    }
  });
});

describe('M4-14 decided day on the public quote', () => {
  // 20:00 UTC on November 16th is November 17th, 01:00 in Pakistan.
  const decidedAt = new Date('2026-11-16T20:00:00.000Z');

  it('AC-1 decidedOn for accepted and rejected', () => {
    for (const status of ['accepted', 'rejected'] as const) {
      expect(buildPublicQuote(source({ status, decidedAt }), TODAY).decidedOn).toBe('2026-11-17');
    }
  });

  it('AC-2 null for draft, sent and expired, and when no decided time was kept', () => {
    for (const status of ['draft', 'sent', 'expired'] as const) {
      expect(buildPublicQuote(source({ status, decidedAt }), TODAY).decidedOn).toBeNull();
    }
    expect(buildPublicQuote(source({ status: 'accepted' }), TODAY).decidedOn).toBeNull();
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
