import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import maxmind, { type CityResponse, type Reader } from 'maxmind';
import { resolve } from 'node:path';
import { AppConfigService } from '../config/app-config.service.js';
import { GEOIP_FILE_PATH } from '../tools/geoip/geoip.logic.js';
import { toVisitLocation, type VisitLocation } from './visits.logic.js';

/**
 * Looks up an address in the DB-IP City Lite file on our own server (spec
 * M7-08), so visitor addresses never leave the API. The file is loaded once at
 * start (about 125 MB of memory). Without it, visits save with no location.
 */
@Injectable()
export class GeoIpService implements OnModuleInit {
  private readonly logger = new Logger('GeoIp');
  private reader: Reader<CityResponse> | undefined;

  constructor(private readonly config: AppConfigService) {}

  async onModuleInit(): Promise<void> {
    // The HTTP tests use a fake lookup; never load 125 MB into every test app.
    if (this.config.nodeEnv === 'test') {
      return;
    }
    try {
      this.reader = await maxmind.open<CityResponse>(resolve(GEOIP_FILE_PATH));
      const month = this.reader.metadata.buildEpoch.toISOString().slice(0, 7);
      this.logger.log(`DB-IP location file loaded (${month})`);
    } catch {
      this.logger.warn('DB-IP location file missing: visits are saved without a location');
    }
  }

  /** AC-3: the approximate location, or `null` for an unknown or private address. */
  lookup(ip: string | undefined): VisitLocation | null {
    if (this.reader === undefined || ip === undefined) {
      return null;
    }
    try {
      return toVisitLocation(this.reader.get(ip));
    } catch {
      // Not an address the file can read: the visit still saves (AC-3).
      return null;
    }
  }
}
