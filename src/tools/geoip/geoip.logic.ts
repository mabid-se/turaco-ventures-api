/**
 * Where the DB-IP City Lite file comes from and where it lives (spec M7-08).
 * Pure: no I/O.
 *
 * DB-IP publishes a new free file on the 1st of each month, named by the UTC
 * month. Render's build downloads it at every deploy; on the 1st the new file
 * may not be out yet, so last month's is the fallback.
 */

const DOWNLOAD_BASE = 'https://download.db-ip.com/free';

/** Relative to the folder the API starts in. Git-ignored; never committed. */
export const GEOIP_FILE_PATH = 'data/geoip/dbip-city-lite.mmdb';

function monthName(year: number, monthIndex: number): string {
  const date = new Date(Date.UTC(year, monthIndex, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** This month's file first, then last month's. */
export function geoipDownloadUrls(now: Date): string[] {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  return [monthName(year, month), monthName(year, month - 1)].map(
    (name) => `${DOWNLOAD_BASE}/dbip-city-lite-${name}.mmdb.gz`,
  );
}
