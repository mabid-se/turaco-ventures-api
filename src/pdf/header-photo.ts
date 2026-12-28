import { readFileSync } from 'node:fs';

/**
 * M9-10 AC-10: turns any photo into the PDF header picture: cut to the header's
 * shape, made small, and shaded dark so the white logo and text stay readable.
 * `sharp` is loaded on first use, so an install without it still starts and
 * makes PDFs with our own photo.
 */

type Sharp = (typeof import('sharp'))['default'];

/** The header is 210 x 92 mm; about 180 dots an inch is sharp enough in print. */
const WIDTH = 1500;
const HEIGHT = Math.round((WIDTH * 92) / 210);
/** Keep a little more of the top than of the bottom, where the sky and peaks are. */
const VERTICAL_FOCUS = 0.18;
/** Refuses absurdly large pictures before they fill the memory. */
const MAX_PIXELS = 60_000_000;

const NAVY = { r: 2, g: 28, b: 40 };

/** Design D's three gradients: from the left, from top and bottom, and the top right corner. */
const SHADE =
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  <defs>
    <linearGradient id="left"><stop offset="0" stop-color="#021c28" stop-opacity=".85"/><stop offset=".38" stop-color="#021c28" stop-opacity=".55"/><stop offset=".72" stop-color="#021c28" stop-opacity="0"/></linearGradient>
    <linearGradient id="ends" x2="0" y2="1"><stop offset="0" stop-color="#021c28" stop-opacity=".7"/><stop offset=".45" stop-color="#021c28" stop-opacity=".15"/><stop offset="1" stop-color="#021c28" stop-opacity=".85"/></linearGradient>
    <linearGradient id="corner" x1="1" y1="0" x2=".62" y2="1"><stop offset="0" stop-color="#021c28" stop-opacity=".7"/><stop offset=".5" stop-color="#021c28" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#corner)"/>
  <rect width="100%" height="100%" fill="url(#ends)"/>
  <rect width="100%" height="100%" fill="url(#left)"/>
</svg>`);

/** Where white text sits (mm), and the brightest grey (0 to 255) it is readable on. */
const TEXT_AREAS = [
  // The number and date: small text, contrast 4.5.
  { left: 125, top: 10, width: 71, height: 20, brightest: 112 },
  // The title: large text, contrast 3.
  { left: 14, top: 38, width: 169, height: 34, brightest: 140 },
];

const mm = (value: number) => Math.round((value * WIDTH) / 210);

let ownPhoto: Buffer | undefined;

/** Our own mountain photo, already shaded, for when there is no other. */
export function defaultHeaderPhoto(): Buffer {
  ownPhoto ??= readFileSync(new URL('./assets/header-default.jpg', import.meta.url));
  return ownPhoto;
}

export async function prepareHeaderPhoto(photo: Buffer): Promise<Buffer> {
  const { default: sharp } = await import('sharp');
  const { data, info } = await sharp(photo, { limitInputPixels: MAX_PIXELS })
    .autoOrient()
    .flatten({ background: NAVY })
    .resize({ width: WIDTH, height: HEIGHT, fit: 'outside' })
    .toColourspace('srgb')
    .png({ compressionLevel: 1 })
    .toBuffer({ resolveWithObject: true });
  const shaded = await sharp(data)
    .extract({
      left: Math.floor((info.width - WIDTH) / 2),
      top: Math.floor((info.height - HEIGHT) * VERTICAL_FOCUS),
      width: WIDTH,
      height: HEIGHT,
    })
    .composite([{ input: SHADE }])
    .png({ compressionLevel: 1 })
    .toBuffer();

  // Snow or a white sky needs more shade than the gradients give.
  const keep = 1 - (await extraShade(sharp, shaded));
  return sharp(shaded)
    .linear(
      [keep, keep, keep],
      [NAVY.r, NAVY.g, NAVY.b].map((value) => value * (1 - keep)),
    )
    .jpeg({ quality: 80 })
    .toBuffer();
}

/** How much navy (0 to 1) to add so the bright parts behind the text are dark enough. */
async function extraShade(sharp: Sharp, image: Buffer): Promise<number> {
  const needed = TEXT_AREAS.map(async (area) => {
    const part = await sharp(image)
      .extract({
        left: mm(area.left),
        top: mm(area.top),
        width: mm(area.width),
        height: mm(area.height),
      })
      .greyscale()
      .png()
      .toBuffer();
    const [grey] = (await sharp(part).stats()).channels;
    const bright = Math.min(grey.max, grey.mean + 2 * grey.stdev);
    return Math.max(0, 1 - area.brightest / bright);
  });
  return Math.max(...(await Promise.all(needed)));
}
