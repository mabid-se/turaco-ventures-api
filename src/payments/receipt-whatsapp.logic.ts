import { COMPANY } from '../common/company/company.constants.js';
import { formatDate } from '../common/format/format-date.logic.js';
import { formatPkr } from '../common/format/format-pkr.logic.js';
import type { WhatsappLang } from '../quotations/whatsapp-text.logic.js';
import type { PaymentMethodValue } from './payments.logic.js';
import {
  METHOD_WORDS_EN,
  cleanReference,
  receiptBalance,
  tripDates,
  type ReceiptSource,
} from './receipt.logic.js';

/**
 * M6-04: the copyable WhatsApp message for a saved payment, in English or Urdu
 * (Q3 A). Pure, so the wording is unit tested. Built from the same source as
 * the PDF, so both show the same numbers and dates (AC-9). Dates stay
 * `May 12th, 2026` in Urdu too, as quotations (M4-07 Q2 A).
 */

type Wording = {
  greeting: (name: string) => string;
  intro: (number: string) => string;
  trip: (title: string, dates: string) => string;
  dateJoiner: string;
  amount: (amount: string, date: string) => string;
  method: (word: string) => string;
  methods: Record<PaymentMethodValue, string>;
  reference: (reference: string) => string;
  paid: (received: string, expected: string | null) => string;
  balance: (amount: string) => string;
  fullyPaid: string;
  contact: (whatsapp: string, phone: string) => string;
};

const ENGLISH: Wording = {
  greeting: (name) => `Assalam o Alaikum ${name},`,
  intro: (number) => `Thank you, we have received your payment. Receipt *${number}*:`,
  trip: (title, dates) => `🧭 Trip: ${title} (${dates})`,
  dateJoiner: 'to',
  amount: (amount, date) => `💰 Amount: *${amount}* on ${date}`,
  method: (word) => `💳 Method: ${word}`,
  methods: METHOD_WORDS_EN,
  reference: (reference) => `🔖 Reference: ${reference}`,
  paid: (received, expected) =>
    `✅ Paid so far: ${received}${expected === null ? '' : ` of ${expected}`}`,
  balance: (amount) => `⏳ Balance due: ${amount}`,
  fullyPaid: '✅ Fully paid',
  contact: (whatsapp, phone) => `Questions? WhatsApp ${whatsapp} or call ${phone}.`,
};

const URDU: Wording = {
  greeting: (name) => `السلام علیکم ${name}،`,
  intro: (number) => `شکریہ، ہمیں آپ کی ادائیگی موصول ہو گئی ہے۔ رسید *${number}*:`,
  trip: (title, dates) => `🧭 ٹرپ: ${title} (${dates})`,
  dateJoiner: 'سے',
  amount: (amount, date) => `💰 رقم: *${amount}*، تاریخ ${date}`,
  method: (word) => `💳 طریقہ: ${word}`,
  methods: {
    cash: 'نقد',
    bank_transfer: 'بینک ٹرانسفر',
    mobile_wallet: 'موبائل والٹ',
    cheque: 'چیک',
    other: 'دیگر',
  },
  reference: (reference) => `🔖 حوالہ: ${reference}`,
  paid: (received, expected) =>
    `✅ اب تک ادا شدہ: ${expected === null ? '' : `کل ${expected} میں سے `}${received}`,
  balance: (amount) => `⏳ بقایا رقم: ${amount}`,
  fullyPaid: '✅ مکمل ادائیگی ہو گئی',
  contact: (whatsapp, phone) => `سوالات کے لیے واٹس ایپ کریں ${whatsapp} یا کال کریں ${phone}۔`,
};

const WORDING: Record<WhatsappLang, Wording> = { en: ENGLISH, ur: URDU };

/** Balance row: left out without a quotation (AC-10); "fully paid" at or below 0 (AC-6). */
function balanceRow(source: ReceiptSource, words: Wording): string | null {
  const balance = receiptBalance(source);
  if (balance.balanceDue === null) {
    return null;
  }
  return balance.fullyPaid ? words.fullyPaid : words.balance(formatPkr(balance.balanceDue));
}

/** The middle block; `null` rows are left out with no empty label (AC-10). */
function detailRows(source: ReceiptSource, words: Wording): string[] {
  const reference = cleanReference(source.reference);
  const rows = [
    words.trip(source.tripTitle, tripDates(source, words.dateJoiner)),
    words.amount(formatPkr(source.amount), formatDate(source.paidAt)),
    words.method(words.methods[source.method]),
    reference === null ? null : words.reference(reference),
    words.paid(
      formatPkr(source.paidSoFar),
      source.expected === null ? null : formatPkr(source.expected),
    ),
    balanceRow(source, words),
  ];
  return rows.filter((row): row is string => row !== null);
}

/** Blocks are separated by one blank line; `\n` line breaks throughout. */
export function buildReceiptWhatsappText(source: ReceiptSource, lang: WhatsappLang): string {
  const words = WORDING[lang];
  return [
    words.greeting(source.customerName),
    words.intro(source.receiptNumber),
    detailRows(source, words).join('\n'),
    words.contact(COMPANY.whatsapp, COMPANY.phone),
  ].join('\n\n');
}
