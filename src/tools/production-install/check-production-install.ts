import { Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { prepareHeaderPhoto } from '../../pdf/header-photo.js';
import { testToolsIn } from './production-install.logic.js';

/**
 * CI runs this inside both production installs (M9-12 AC-1 to AC-3). It fails
 * when a header photo cannot be prepared or a test tool is installed.
 */
const logger = new Logger('ProductionInstall');

for (const format of ['jpeg', 'png', 'webp'] as const) {
  const photo = await sharp({
    create: { width: 1600, height: 1000, channels: 3, background: '#7a9ab0' },
  })
    .toFormat(format)
    .toBuffer();
  await prepareHeaderPhoto(photo);
}
logger.log('Header photos work for JPG, PNG and WebP');

// npm's own list of what is in node_modules.
const installed = JSON.parse(readFileSync('node_modules/.package-lock.json', 'utf8')) as {
  packages: Record<string, unknown>;
};
const testTools = testToolsIn(Object.keys(installed.packages));
if (testTools.length > 0) {
  throw new Error(`Test tools are installed: ${testTools.join(', ')}`);
}
logger.log('No test tools are installed');
