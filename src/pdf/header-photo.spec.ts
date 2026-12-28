import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { defaultHeaderPhoto, prepareHeaderPhoto } from './header-photo.js';

/** WCAG contrast of white text on one pixel. */
function whiteContrast(pixel: readonly number[]): number {
  const [r, g, b] = pixel.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

function photo(format: 'webp' | 'png' | 'jpeg', width = 2400, height = 1600): Promise<Buffer> {
  const image = sharp({ create: { width, height, channels: 3, background: '#ffffff' } });
  return image.toFormat(format).toBuffer();
}

describe('M9-10 header photo (AC-10)', () => {
  it('makes any accepted photo a small JPEG of the header shape', async () => {
    for (const format of ['webp', 'png', 'jpeg'] as const) {
      const result = await prepareHeaderPhoto(await photo(format));
      const { format: type, width, height } = await sharp(result).metadata();
      expect(type).toBe('jpeg');
      expect(width / height).toBeCloseTo(210 / 92, 1);
      expect(result.length).toBeLessThan(500_000);
    }
  });

  it('works for a portrait and for a very small photo', async () => {
    for (const [width, height] of [
      [600, 1800],
      [40, 30],
    ]) {
      const { width: made } = await sharp(
        await prepareHeaderPhoto(await photo('png', width, height)),
      ).metadata();
      expect(made).toBeGreaterThan(1000);
    }
  });

  it('keeps white text readable even on a white photo', async () => {
    const { data, info } = await sharp(await prepareHeaderPhoto(await photo('jpeg')))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const at = (xMm: number, yMm: number) => {
      const x = Math.round((xMm / 210) * (info.width - 1));
      const y = Math.round((yMm / 92) * (info.height - 1));
      const start = (y * info.width + x) * info.channels;
      return whiteContrast([...data.subarray(start, start + 3)]);
    };
    // The number and date at the top right (4.5), then the large title (3).
    for (const x of [140, 165, 190]) {
      for (const y of [6, 15, 25]) {
        expect(at(x, y)).toBeGreaterThanOrEqual(4.5);
        // The amber word "Quotation" has 0.53 of white's contrast.
        expect(at(x, y) * 0.53).toBeGreaterThanOrEqual(3);
      }
    }
    for (const x of [16, 60, 100, 140, 181]) {
      for (const y of [42, 55, 70]) expect(at(x, y)).toBeGreaterThanOrEqual(3);
    }
  });

  it('refuses a file that is not a photo', async () => {
    await expect(prepareHeaderPhoto(Buffer.from('<html>not found</html>'))).rejects.toThrow(
      'unsupported image format',
    );
  });

  it('has our own photo ready, already in the header shape', async () => {
    const { format, width, height } = await sharp(defaultHeaderPhoto()).metadata();
    expect(format).toBe('jpeg');
    expect(width / height).toBeCloseTo(210 / 92, 1);
  });
});
