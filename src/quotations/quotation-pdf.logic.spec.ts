import { describe, expect, it } from 'vitest';
import { COMPANY, QUOTATION_TERMS } from '../common/company/company.constants.js';
import {
  buildQuotationPdfView,
  quotationPdfFileName,
  type QuotationPdfSource,
} from './quotation-pdf.logic.js';

/** The section 10 worked example as saved: subtotal 336,000, discount 6,000. */
function source(overrides: Partial<QuotationPdfSource> = {}): QuotationPdfSource {
  return {
    number: 'QT-2026-0001',
    status: 'sent',
    type: 'trip',
    issuedAt: new Date('2026-05-11T20:30:00.000Z'),
    validUntil: '2026-05-19',
    travelStartDate: '2026-07-05',
    customerName: 'Ayesha Khan',
    notes: null,
    items: [
      { description: 'Hotel One, Deluxe Room', quantity: 12, unitPrice: 8_000, lineTotal: 96_000 },
      { description: 'Coaster', quantity: 5, unitPrice: 30_000, lineTotal: 150_000 },
      { description: 'Guide', quantity: 1, unitPrice: 10_000, lineTotal: 10_000 },
      { description: 'Hunza trip, adults', quantity: 2, unitPrice: 40_000, lineTotal: 80_000 },
    ],
    subtotal: 336_000,
    discount: 6_000,
    total: 330_000,
    ...overrides,
  };
}

describe('quotation PDF view (M4-05)', () => {
  it('AC-1 names the file by the quotation number', () => {
    expect(quotationPdfFileName('QT-2026-0001')).toBe('QT-2026-0001.pdf');
  });

  it('AC-2 header has branding, number, issue date', () => {
    const view = buildQuotationPdfView(source());

    expect(view.company).toEqual(COMPANY);
    expect(view.company).toMatchObject({
      name: 'Turaco Ventures',
      phone: '+92 330 5978097',
      whatsapp: '+92 305 3554532',
      email: 'turacoventures@gmail.com',
      address: 'D17, Sir Syed Street, Iqbal Boulevard, Sector D, DHA Phase II, Islamabad, Pakistan',
    });
    expect(view.number).toBe('QT-2026-0001');
    // 20:30 UTC on May 11th is already May 12th in Pakistan.
    expect(view.issuedOn).toBe('May 12th, 2026');
  });

  it('AC-3 customer block and validity in words', () => {
    const view = buildQuotationPdfView(source());
    expect(view).toMatchObject({
      customerName: 'Ayesha Khan',
      typeLabel: 'Trip',
      travelStart: 'July 5th, 2026',
      validUntil: 'Valid until May 19th, 2026',
    });

    const noDate = buildQuotationPdfView(source({ travelStartDate: null, type: 'transport' }));
    expect(noDate.travelStart).toBeNull();
    expect(noDate.typeLabel).toBe('Transport');
  });

  it('AC-4 lines and totals as PKR; no zero discount', () => {
    const view = buildQuotationPdfView(source());
    expect(view.lines).toEqual([
      {
        description: 'Hotel One, Deluxe Room',
        quantity: '12',
        unitPrice: 'PKR 8,000',
        lineTotal: 'PKR 96,000',
      },
      { description: 'Coaster', quantity: '5', unitPrice: 'PKR 30,000', lineTotal: 'PKR 150,000' },
      { description: 'Guide', quantity: '1', unitPrice: 'PKR 10,000', lineTotal: 'PKR 10,000' },
      {
        description: 'Hunza trip, adults',
        quantity: '2',
        unitPrice: 'PKR 40,000',
        lineTotal: 'PKR 80,000',
      },
    ]);
    expect(view.totals).toEqual([
      { label: 'Subtotal', amount: 'PKR 336,000' },
      { label: 'Discount', amount: '- PKR 6,000' },
      { label: 'Total', amount: 'PKR 330,000' },
    ]);

    const noDiscount = buildQuotationPdfView(
      source({ discount: 0, subtotal: 330_000, total: 330_000 }),
    );
    expect(noDiscount.totals).toEqual([
      { label: 'Subtotal', amount: 'PKR 330,000' },
      { label: 'Total', amount: 'PKR 330,000' },
    ]);
  });

  it('AC-6 no cost, margin, vendor or contact data', () => {
    // A caller that passes a whole saved row must still not leak internal fields.
    const saved = {
      ...source(),
      costTotal: 271_000,
      margin: 59_000,
      phone: '+923001234567',
      email: 'ayesha@example.com',
      vendor: { name: 'Northern Lodges' },
      items: source().items.map((item) => ({ ...item, unitCost: 6_123 })),
    } as QuotationPdfSource;

    const text = JSON.stringify(buildQuotationPdfView(saved));
    for (const hidden of ['271', '59,000', '6,123', '+923001234567', 'ayesha@', 'Northern']) {
      expect(text).not.toContain(hidden);
    }
  });

  it('AC-7 notes then standard terms', () => {
    const withNotes = buildQuotationPdfView(source({ notes: 'Breakfast included.' }));
    expect(withNotes.notes).toBe('Breakfast included.');
    expect(withNotes.terms).toEqual(QUOTATION_TERMS);
    expect(QUOTATION_TERMS).toHaveLength(6);
    expect(QUOTATION_TERMS[0]).toBe(
      'Prices are valid until the date shown; after it they may change.',
    );

    for (const empty of [null, '', '   ']) {
      const view = buildQuotationPdfView(source({ notes: empty }));
      expect(view.notes).toBeNull();
      expect(view.terms).toEqual(QUOTATION_TERMS);
    }
  });

  it('AC-8 shown status printed', () => {
    const labels = (['draft', 'sent', 'accepted', 'rejected', 'expired'] as const).map(
      (status) => buildQuotationPdfView(source({ status })).statusLabel,
    );
    expect(labels).toEqual(['Draft', null, 'Accepted', 'Rejected', 'Expired']);
  });
});
