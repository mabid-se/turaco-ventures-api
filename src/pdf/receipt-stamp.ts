import { readFileSync } from 'node:fs';
import { COLOURS } from './pdf-text.js';

/**
 * M9-11: the company stamp as a picture for the receipt. The signed file is a
 * drawing; it is turned into dots on the page's own colour, so a clean copy
 * cannot simply be lifted out of the PDF. `sharp` is loaded on first use, so an
 * install without it still makes receipts, with the unsigned stamp.
 */

/** 38 mm wide in print: more than 500 dots an inch. */
const SIZE = 800;
/** The drawings are 40 mm wide; this many dots an inch makes them about `SIZE` wide. */
const DENSITY = 508;

let unsigned: Buffer | undefined;

/** Stamp B without a signature, made with `prepareStamp` from docs/design/stamp. */
export function unsignedStamp(): Buffer {
  unsigned ??= readFileSync(new URL('./assets/stamp-b.png', import.meta.url));
  return unsigned;
}

/** Fails when the file is not a whole picture. */
export async function prepareStamp(file: Buffer): Promise<Buffer> {
  const { default: sharp } = await import('sharp');
  return sharp(file, { density: DENSITY })
    .resize(SIZE, SIZE, { fit: 'contain', background: COLOURS.page })
    .flatten({ background: COLOURS.page })
    .toColourspace('srgb')
    .png()
    .toBuffer();
}
