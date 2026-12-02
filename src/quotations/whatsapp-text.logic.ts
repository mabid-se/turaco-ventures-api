import { COMPANY } from '../common/company/company.constants.js';
import { formatDate } from '../common/format/format-date.logic.js';
import { formatPkr } from '../common/format/format-pkr.logic.js';

/**
 * M4-07: the copyable WhatsApp message for a saved quotation, in English or
 * Urdu. Pure, so the wording is unit tested. Only the fields listed in the
 * source are read, so cost, notes and contact data never reach the text (AC-7).
 * The wording is fixed here (Q1 A); dates stay `May 12th, 2026` in Urdu (Q2 A).
 */

export const WHATSAPP_LANGS = ['en', 'ur'] as const;
export type WhatsappLang = (typeof WHATSAPP_LANGS)[number];

export type WhatsappTextSource = {
  number: string;
  customerName: string;
  destination: string | null;
  /** `YYYY-MM-DD` */
  travelStartDate: string | null;
  days: number | null;
  adults: number;
  children: number;
  /** The saved line descriptions, in order. */
  lines: readonly string[];
  total: number;
  /** `YYYY-MM-DD` */
  validUntil: string;
  shareUrl: string | null;
};

type Wording = {
  greeting: (name: string) => string;
  intro: (number: string) => string;
  destination: (place: string) => string;
  travel: (when: string) => string;
  days: (days: number) => string;
  people: (people: number) => string;
  children: (children: number) => string;
  includes: string;
  total: (amount: string) => string;
  validUntil: (date: string) => string;
  link: (url: string) => string;
  contact: (whatsapp: string, phone: string) => string;
};

const ENGLISH: Wording = {
  greeting: (name) => `Assalam o Alaikum ${name},`,
  intro: (number) => `Thank you for choosing ${COMPANY.name}. Your quotation *${number}*:`,
  destination: (place) => `📍 Destination: ${place}`,
  travel: (when) => `📅 Travel: ${when}`,
  days: (days) => `${days} ${days === 1 ? 'day' : 'days'}`,
  people: (people) => `👥 People: ${people}`,
  children: (children) =>
    ` including ${children} ${children === 1 ? 'child' : 'children'} (under 10)`,
  includes: '✅ Includes:',
  total: (amount) => `💰 Total: *${amount}*`,
  validUntil: (date) => `⏳ Valid until: ${date}`,
  link: (url) => `View your quote: ${url}`,
  contact: (whatsapp, phone) => `Questions? WhatsApp ${whatsapp} or call ${phone}.`,
};

const URDU: Wording = {
  greeting: (name) => `السلام علیکم ${name}،`,
  intro: (number) => `${COMPANY.name} کا انتخاب کرنے کا شکریہ۔ آپ کی کوٹیشن *${number}*:`,
  destination: (place) => `📍 منزل: ${place}`,
  travel: (when) => `📅 سفر: ${when}`,
  days: (days) => `${days} دن`,
  people: (people) => `👥 افراد: ${people} لوگ`,
  children: (children) => ` بمع ${children} ${children === 1 ? 'بچہ' : 'بچے'} (10 سال سے کم عمر)`,
  includes: '✅ شامل ہے:',
  total: (amount) => `💰 کل رقم: *${amount}*`,
  validUntil: (date) => `⏳ آخری تاریخ: ${date}`,
  link: (url) => `اپنی کوٹیشن دیکھیں: ${url}`,
  contact: (whatsapp, phone) => `سوالات کے لیے واٹس ایپ کریں ${whatsapp} یا کال کریں ${phone}۔`,
};

const WORDING: Record<WhatsappLang, Wording> = { en: ENGLISH, ur: URDU };

/** The lead's trip title, else its destination name, else its own text. */
export function pickDestination(lead: {
  tripTitle: string | null;
  destinationName: string | null;
  destinationText: string | null;
}): string | null {
  const text = lead.destinationText?.trim() ?? '';
  return lead.tripTitle ?? lead.destinationName ?? (text.length === 0 ? null : text);
}

/** `May 12th, 2026 (5 days)`, either part alone, or `null` when both are missing (AC-4). */
function travelRow(source: WhatsappTextSource, words: Wording): string | null {
  const date = source.travelStartDate === null ? null : formatDate(source.travelStartDate);
  const days = source.days === null ? null : words.days(source.days);
  const when = date !== null && days !== null ? `${date} (${days})` : (date ?? days);
  return when === null ? null : words.travel(when);
}

function peopleRow(source: WhatsappTextSource, words: Wording): string {
  const people = words.people(source.adults + source.children);
  return source.children > 0 ? people + words.children(source.children) : people;
}

/** The middle block; `null` rows are left out with no empty label (AC-4). */
function detailRows(source: WhatsappTextSource, words: Wording): string[] {
  const rows = [
    source.destination === null ? null : words.destination(source.destination),
    travelRow(source, words),
    peopleRow(source, words),
    words.includes,
    ...source.lines.map((line) => `• ${line}`),
    words.total(formatPkr(source.total)),
    words.validUntil(formatDate(source.validUntil)),
  ];
  return rows.filter((row): row is string => row !== null);
}

/** Blocks are separated by one blank line; `\n` line breaks throughout. */
export function buildWhatsappText(source: WhatsappTextSource, lang: WhatsappLang): string {
  const words = WORDING[lang];
  const blocks = [
    words.greeting(source.customerName),
    words.intro(source.number),
    detailRows(source, words).join('\n'),
    source.shareUrl === null ? null : words.link(source.shareUrl),
    words.contact(COMPANY.whatsapp, COMPANY.phone),
  ];
  return blocks.filter((block): block is string => block !== null).join('\n\n');
}
