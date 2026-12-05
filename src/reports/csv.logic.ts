/**
 * A tiny CSV writer (spec M6-06 AC-8). Pure: no Nest, no I/O.
 * No library: quoting and the formula guard are all a report needs.
 */

export type CsvCell = string | number | null;

/** A hidden marker at the start of the file so Excel reads it as UTF-8 (Urdu names). */
export const CSV_BOM = '﻿';

/** Text Excel would run as a formula: `=`, `+`, `-`, `@`, a tab or a carriage return first. */
const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;

/**
 * Numbers are written as they are (a loss stays -12000). Text that looks like
 * a formula gets a leading `'`, so Excel shows it as text; text with a comma,
 * quote or line break is quoted, with inner quotes doubled. null is empty.
 */
function cell(value: CsvCell): string {
  if (value === null) {
    return '';
  }
  if (typeof value === 'number') {
    return String(value);
  }
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** One line per row, each ending in CRLF (what Excel expects). */
export function toCsv(rows: CsvCell[][]): string {
  return rows.map((row) => `${row.map(cell).join(',')}\r\n`).join('');
}
