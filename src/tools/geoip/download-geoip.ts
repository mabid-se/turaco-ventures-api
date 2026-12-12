import { Logger } from '@nestjs/common';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { geoipDownloadUrls } from './geoip.logic.js';

const logger = new Logger('GeoIpDownload');

/** The file is about 60 MB; give a slow build machine time. */
const DOWNLOAD_TIMEOUT_MS = 120_000;

export type DownloadGeoipOptions = {
  /** Where the unpacked file is saved. */
  target: string;
  now?: Date;
  fetchFn?: typeof fetch;
};

export type DownloadGeoipResult = { ok: true; file: string } | { ok: false };

async function fetchUnpacked(url: string, fetchFn: typeof fetch): Promise<Buffer | undefined> {
  try {
    const response = await fetchFn(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    if (!response.ok) {
      return undefined;
    }
    return gunzipSync(Buffer.from(await response.arrayBuffer()));
  } catch {
    // Network error, time limit or a body that is not gzip: try the next file.
    return undefined;
  }
}

/** Writes beside the target first, so a cut-off write never leaves a broken file. */
async function saveAtomically(target: string, bytes: Buffer): Promise<void> {
  await mkdir(dirname(target), { recursive: true });
  const partial = `${target}.partial`;
  await writeFile(partial, bytes);
  await rm(target, { force: true });
  await rename(partial, target);
}

/**
 * Downloads this month's DB-IP City Lite file, else last month's (spec M7-08
 * AC-9). It never throws: a failed download must not fail the deploy (Q2 A);
 * the API then saves visits without a location.
 */
export async function downloadGeoip(options: DownloadGeoipOptions): Promise<DownloadGeoipResult> {
  const fetchFn = options.fetchFn ?? fetch;
  for (const url of geoipDownloadUrls(options.now ?? new Date())) {
    const bytes = await fetchUnpacked(url, fetchFn);
    if (bytes !== undefined) {
      await saveAtomically(options.target, bytes);
      const file = url.slice(url.lastIndexOf('/') + 1);
      logger.log(`DB-IP file saved: ${file}`);
      return { ok: true, file };
    }
  }
  logger.warn(
    'DB-IP download failed: visits will be saved without a location until the next deploy',
  );
  return { ok: false };
}
