/**
 * Numbers that start again each year, such as `TR-2026-0001` (M9-02). Pure: the
 * caller passes the time and the serial.
 */

/** Pakistan is UTC+5 all year (no daylight saving). */
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;

/** The Pakistan calendar year that contains this instant, as `YYYY`. */
export function pakistanYear(at: Date): string {
  return String(new Date(at.getTime() + PAKISTAN_OFFSET_MS).getUTCFullYear());
}

/** Four digits at least; `TR-2026-12345` after 9999. */
export function formatYearlyNumber(prefix: string, year: string, serial: number): string {
  return `${prefix}-${year}-${String(serial).padStart(4, '0')}`;
}
