import { geoipDownloadUrls, GEOIP_FILE_PATH } from './geoip.logic.js';

const BASE = 'https://download.db-ip.com/free';

describe('geoipDownloadUrls (M7-08 AC-9)', () => {
  it("tries this month's file first, then last month's", () => {
    expect(geoipDownloadUrls(new Date('2026-12-13T10:00:00Z'))).toEqual([
      `${BASE}/dbip-city-lite-2026-12.mmdb.gz`,
      `${BASE}/dbip-city-lite-2026-11.mmdb.gz`,
    ]);
  });

  it('falls back across the new year on January 1st, before the new file is out', () => {
    expect(geoipDownloadUrls(new Date('2027-01-01T03:00:00Z'))).toEqual([
      `${BASE}/dbip-city-lite-2027-01.mmdb.gz`,
      `${BASE}/dbip-city-lite-2026-12.mmdb.gz`,
    ]);
  });

  it('uses the UTC month, the month DB-IP names its files by', () => {
    expect(geoipDownloadUrls(new Date('2026-11-30T23:30:00Z'))[0]).toBe(
      `${BASE}/dbip-city-lite-2026-11.mmdb.gz`,
    );
  });
});

describe('GEOIP_FILE_PATH', () => {
  it('is one fixed place outside git, read by the API at start', () => {
    expect(GEOIP_FILE_PATH).toBe('data/geoip/dbip-city-lite.mmdb');
  });
});
