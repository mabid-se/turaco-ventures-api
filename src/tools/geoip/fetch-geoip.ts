import { Logger } from '@nestjs/common';
import { downloadGeoip } from './download-geoip.js';
import { GEOIP_FILE_PATH } from './geoip.logic.js';

/**
 * `npm run geoip:download`, run by Render's build after `npm run build`
 * (spec M7-08 AC-9). It always exits 0, so nothing about the location file
 * can fail a deploy (Q2 A), not even a failed save such as a full disk.
 */
downloadGeoip({ target: GEOIP_FILE_PATH }).catch((error: unknown) => {
  const reason = error instanceof Error ? error.message : String(error);
  new Logger('GeoIpDownload').warn(`DB-IP file could not be saved: ${reason}`);
});
