/**
 * The one human-readable date helper for generated text (notes, PDFs,
 * receipts, WhatsApp text). JSON responses keep UTC ISO strings; this helper
 * is only for words a person reads.
 *
 * Format: `May 12th, 2026`, Pakistan time. A date-only value never shifts.
 */

const PAKISTAN_TIME_ZONE = 'Asia/Karachi';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 1 -> st, 2 -> nd, 3 -> rd, 11..13 -> th, everything else -> th. */
export function ordinalSuffix(day: number): string {
  const lastTwo = day % 100;
  if (lastTwo >= 11 && lastTwo <= 13) {
    return 'th';
  }

  switch (day % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}

function formatParts(year: number, month: number, day: number): string {
  const monthName = MONTH_NAMES[month - 1];
  if (monthName === undefined || day < 1 || day > 31) {
    throw new RangeError('Invalid calendar date');
  }
  return `${monthName} ${day}${ordinalSuffix(day)}, ${year}`;
}

function formatInPakistan(value: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: PAKISTAN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);

  const year = Number(parts.find((part) => part.type === 'year')?.value ?? '0');
  const month = Number(parts.find((part) => part.type === 'month')?.value ?? '0');
  const day = Number(parts.find((part) => part.type === 'day')?.value ?? '0');

  return formatParts(year, month, day);
}

/** Format a date-only string or a timestamp; date-only values never shift. */
export function formatDate(value: Date | string): string {
  if (typeof value === 'string') {
    const dateOnly = DATE_ONLY_PATTERN.exec(value);
    if (dateOnly !== null) {
      return formatParts(Number(dateOnly[1]), Number(dateOnly[2]), Number(dateOnly[3]));
    }
    return formatInPakistan(new Date(value));
  }

  return formatInPakistan(value);
}
