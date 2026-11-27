/**
 * Lead numbers (M2-13): `TV` + the Pakistan year and month the lead was
 * received (`YYMM`) + `.` + a serial that restarts at 1 each month, for example
 * `TV 2611.58`. Pure: the caller passes the time and the serial.
 */

/** Pakistan is UTC+5 all year (no daylight saving). */
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000;

/** The `YYMM` of the Pakistan month that contains this instant. */
export function leadNumberPeriod(receivedAt: Date): string {
  const local = new Date(receivedAt.getTime() + PAKISTAN_OFFSET_MS);
  const year = String(local.getUTCFullYear() % 100).padStart(2, '0');
  const month = String(local.getUTCMonth() + 1).padStart(2, '0');
  return `${year}${month}`;
}

export function formatLeadNumber(period: string, serial: number): string {
  return `TV ${period}.${serial}`;
}

const NUMBER_PART = /^[\d.]*\d[\d.]*$/;

/**
 * The part of a search that can match a stored lead number, or `null`.
 * `TV 2611.58`, `tv2611.58` and `2611.58` all become `2611.58`, which the
 * stored `TV 2611.58` contains.
 */
export function leadNumberSearchText(query: string): string | null {
  const compact = query.replace(/\s+/g, '').replace(/^tv/i, '');
  return NUMBER_PART.test(compact) ? compact : null;
}
