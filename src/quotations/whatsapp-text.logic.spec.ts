import {
  buildWhatsappText,
  pickDestination,
  type WhatsappTextSource,
} from './whatsapp-text.logic.js';

/** A full quotation: every optional row is present. */
function source(overrides: Partial<WhatsappTextSource> = {}): WhatsappTextSource {
  return {
    number: 'QT-2026-0001',
    customerName: 'Ayesha Khan',
    destination: 'Hunza Valley',
    travelStartDate: '2026-05-12',
    days: 5,
    adults: 8,
    children: 3,
    lines: ['Hunza Serena, Deluxe room', 'Toyota Prado 4x4'],
    total: 125_000,
    validUntil: '2026-05-20',
    shareUrl: 'https://turacoventures.com/q/abc',
    ...overrides,
  };
}

const ENGLISH = [
  'Assalam o Alaikum Ayesha Khan,',
  '',
  'Thank you for choosing Turaco Ventures. Your quotation *QT-2026-0001*:',
  '',
  '📍 Destination: Hunza Valley',
  '📅 Travel: May 12th, 2026 (5 days)',
  '👥 People: 11 including 3 children (under 10)',
  '✅ Includes:',
  '• Hunza Serena, Deluxe room',
  '• Toyota Prado 4x4',
  '💰 Total: *PKR 125,000*',
  '⏳ Valid until: May 20th, 2026',
  '',
  'View your quote: https://turacoventures.com/q/abc',
  '',
  'Questions? WhatsApp +92 305 3554532 or call +92 330 5978097.',
].join('\n');

const URDU = [
  'السلام علیکم Ayesha Khan،',
  '',
  'Turaco Ventures کا انتخاب کرنے کا شکریہ۔ آپ کی کوٹیشن *QT-2026-0001*:',
  '',
  '📍 منزل: Hunza Valley',
  '📅 سفر: May 12th, 2026 (5 دن)',
  '👥 افراد: 11 لوگ بمع 3 بچے (10 سال سے کم عمر)',
  '✅ شامل ہے:',
  '• Hunza Serena, Deluxe room',
  '• Toyota Prado 4x4',
  '💰 کل رقم: *PKR 125,000*',
  '⏳ آخری تاریخ: May 20th, 2026',
  '',
  'اپنی کوٹیشن دیکھیں: https://turacoventures.com/q/abc',
  '',
  'سوالات کے لیے واٹس ایپ کریں +92 305 3554532 یا کال کریں +92 330 5978097۔',
].join('\n');

describe('M4-07 WhatsApp text', () => {
  it('AC-3 every row in order, lines as bullets (English)', () => {
    expect(buildWhatsappText(source(), 'en')).toBe(ENGLISH);
  });

  it('AC-2 Urdu text with the same number, dates, amounts and lines', () => {
    expect(buildWhatsappText(source(), 'ur')).toBe(URDU);
  });

  it('AC-4 empty parts left out, no 0 children', () => {
    const bare = source({
      destination: null,
      travelStartDate: null,
      days: null,
      adults: 2,
      children: 0,
      shareUrl: null,
    });

    const english = buildWhatsappText(bare, 'en');
    expect(english).toBe(
      [
        'Assalam o Alaikum Ayesha Khan,',
        '',
        'Thank you for choosing Turaco Ventures. Your quotation *QT-2026-0001*:',
        '',
        '👥 People: 2',
        '✅ Includes:',
        '• Hunza Serena, Deluxe room',
        '• Toyota Prado 4x4',
        '💰 Total: *PKR 125,000*',
        '⏳ Valid until: May 20th, 2026',
        '',
        'Questions? WhatsApp +92 305 3554532 or call +92 330 5978097.',
      ].join('\n'),
    );
    const urdu = buildWhatsappText(bare, 'ur');
    expect(urdu).toContain('👥 افراد: 2 لوگ\n');
    for (const label of ['منزل', 'سفر', 'دیکھیں']) {
      expect(urdu).not.toContain(label);
    }
  });

  it('AC-4 travel row with only a date or only days; one child', () => {
    const dateOnly = buildWhatsappText(source({ days: null }), 'en');
    expect(dateOnly).toContain('📅 Travel: May 12th, 2026\n');
    const daysOnly = buildWhatsappText(source({ travelStartDate: null, days: 1 }), 'en');
    expect(daysOnly).toContain('📅 Travel: 1 day\n');
    expect(buildWhatsappText(source({ travelStartDate: null }), 'ur')).toContain('📅 سفر: 5 دن\n');

    const oneChild = source({ adults: 2, children: 1 });
    expect(buildWhatsappText(oneChild, 'en')).toContain(
      '👥 People: 3 including 1 child (under 10)',
    );
    expect(buildWhatsappText(oneChild, 'ur')).toContain(
      '👥 افراد: 3 لوگ بمع 1 بچہ (10 سال سے کم عمر)',
    );
  });

  it('AC-5 link row only when a link exists', () => {
    expect(buildWhatsappText(source(), 'en')).toContain('View your quote:');
    expect(buildWhatsappText(source({ shareUrl: null }), 'en')).not.toContain('View your quote');
    expect(buildWhatsappText(source({ shareUrl: null }), 'en')).not.toContain('/q/');
  });

  it('AC-7 no cost, margin, vendor or contact data', () => {
    // A careless caller passes the whole row; only the listed fields may be used.
    const leaky = {
      ...source(),
      costTotal: 98_765,
      unitCost: 43_210,
      vendorName: 'Secret Vendor',
      notes: 'Internal: price sensitive',
      phone: '+923001234567',
      email: 'ayesha@example.com',
      createdBy: 'Staff Person',
    } as WhatsappTextSource;

    for (const lang of ['en', 'ur'] as const) {
      const text = buildWhatsappText(leaky, lang);
      for (const hidden of [
        '98,765',
        '98765',
        '43,210',
        'Secret Vendor',
        'Internal',
        '+923001234567',
        'ayesha@example.com',
        'Staff Person',
      ]) {
        expect(text).not.toContain(hidden);
      }
    }
  });

  it('AC-8 dates in words in both languages', () => {
    const late = source({ travelStartDate: '2027-07-01', validUntil: '2027-06-23' });
    for (const lang of ['en', 'ur'] as const) {
      const text = buildWhatsappText(late, lang);
      expect(text).toContain('July 1st, 2027');
      expect(text).toContain('June 23rd, 2027');
      expect(text).not.toContain('2027-07-01');
    }
  });

  it('destination: trip title, else destination name, else destination text', () => {
    expect(
      pickDestination({ tripTitle: 'Hunza Tour', destinationName: 'Hunza', destinationText: 'x' }),
    ).toBe('Hunza Tour');
    expect(
      pickDestination({ tripTitle: null, destinationName: 'Hunza', destinationText: 'x' }),
    ).toBe('Hunza');
    expect(
      pickDestination({ tripTitle: null, destinationName: null, destinationText: '  Skardu ' }),
    ).toBe('Skardu');
    expect(
      pickDestination({ tripTitle: null, destinationName: null, destinationText: '   ' }),
    ).toBeNull();
  });
});
