import { describe, expect, it } from 'vitest';
import type { ReceiptSource } from './receipt.logic.js';
import { buildReceiptWhatsappText } from './receipt-whatsapp.logic.js';

function source(overrides: Partial<ReceiptSource> = {}): ReceiptSource {
  return {
    receiptNumber: 'RC-2026-0008',
    amount: 50_000,
    method: 'bank_transfer',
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

describe('receipt WhatsApp text (M6-04)', () => {
  it('AC-9 English rows in order', () => {
    expect(buildReceiptWhatsappText(source(), 'en')).toBe(
      [
        'Assalam o Alaikum Ayesha Khan,',
        '',
        'Thank you, we have received your payment. Receipt *RC-2026-0008*:',
        '',
        '🧭 Trip: Hunza Valley (May 12th, 2026 to May 16th, 2026)',
        '💰 Amount: *PKR 50,000* on May 12th, 2026',
        '💳 Method: Bank transfer',
        '🔖 Reference: TRX-88213',
        '✅ Paid so far: PKR 50,000 of PKR 120,000',
        '⏳ Balance due: PKR 70,000',
        '',
        'Questions? WhatsApp +92 305 3554532 or call +92 330 5978097.',
      ].join('\n'),
    );
  });

  it('AC-9 Urdu rows in order, same numbers and dates', () => {
    expect(buildReceiptWhatsappText(source(), 'ur')).toBe(
      [
        'السلام علیکم Ayesha Khan،',
        '',
        'شکریہ، ہمیں آپ کی ادائیگی موصول ہو گئی ہے۔ رسید *RC-2026-0008*:',
        '',
        '🧭 ٹرپ: Hunza Valley (May 12th, 2026 سے May 16th, 2026)',
        '💰 رقم: *PKR 50,000*، تاریخ May 12th, 2026',
        '💳 طریقہ: بینک ٹرانسفر',
        '🔖 حوالہ: TRX-88213',
        '✅ اب تک ادا شدہ: کل PKR 120,000 میں سے PKR 50,000',
        '⏳ بقایا رقم: PKR 70,000',
        '',
        'سوالات کے لیے واٹس ایپ کریں +92 305 3554532 یا کال کریں +92 330 5978097۔',
      ].join('\n'),
    );
  });

  it('AC-9 method words in both languages', () => {
    const methodRow = (method: ReceiptSource['method'], lang: 'en' | 'ur') =>
      buildReceiptWhatsappText(source({ method }), lang)
        .split('\n')
        .find((row) => row.startsWith('💳'));
    expect(methodRow('cash', 'en')).toBe('💳 Method: Cash');
    expect(methodRow('mobile_wallet', 'en')).toBe('💳 Method: Mobile wallet');
    expect(methodRow('cheque', 'en')).toBe('💳 Method: Cheque');
    expect(methodRow('other', 'en')).toBe('💳 Method: Other');
    expect(methodRow('cash', 'ur')).toBe('💳 طریقہ: نقد');
    expect(methodRow('mobile_wallet', 'ur')).toBe('💳 طریقہ: موبائل والٹ');
    expect(methodRow('cheque', 'ur')).toBe('💳 طریقہ: چیک');
    expect(methodRow('other', 'ur')).toBe('💳 طریقہ: دیگر');
  });

  it('AC-10 empty rows left out', () => {
    const text = buildReceiptWhatsappText(source({ reference: null, expected: null }), 'en');
    expect(text).not.toContain('Reference');
    expect(text).not.toContain('Balance');
    expect(text).toContain('✅ Paid so far: PKR 50,000\n\nQuestions?');
    const urdu = buildReceiptWhatsappText(source({ reference: ' ', expected: null }), 'ur');
    expect(urdu).not.toContain('حوالہ');
    expect(urdu).not.toContain('بقایا');
    expect(urdu).toContain('✅ اب تک ادا شدہ: PKR 50,000\n\n');
  });

  it('AC-6 overpaid or exact shows fully paid', () => {
    for (const paidSoFar of [120_000, 125_000]) {
      expect(buildReceiptWhatsappText(source({ paidSoFar }), 'en')).toContain('✅ Fully paid');
      expect(buildReceiptWhatsappText(source({ paidSoFar }), 'ur')).toContain(
        '✅ مکمل ادائیگی ہو گئی',
      );
    }
  });

  it('AC-7 no note, cost or contact data', () => {
    const text = buildReceiptWhatsappText(source(), 'en');
    for (const hidden of ['Note', 'Cost', 'Margin', 'Expense', '@', 'Received by']) {
      expect(text).not.toContain(hidden);
    }
  });

  it('AC-8 dates in words in both languages', () => {
    for (const lang of ['en', 'ur'] as const) {
      const text = buildReceiptWhatsappText(source(), lang);
      expect(text).toContain('May 12th, 2026');
      expect(text).toContain('May 16th, 2026');
      expect(text).not.toContain('2026-05');
    }
  });
});
