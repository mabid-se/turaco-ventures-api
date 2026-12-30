import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { MADE_UP_STAMP } from '../../test/helpers/fake-bucket.js';
import { prepareStamp, unsignedStamp } from './receipt-stamp.js';

describe('M9-11 receipt stamp picture', () => {
  it('AC-7 draws the file as a sharp square picture on the page colour', async () => {
    const image = sharp(await prepareStamp(MADE_UP_STAMP));
    const { format, width, height, hasAlpha } = await image.metadata();
    expect({ format, width, height, hasAlpha }).toEqual({
      format: 'png',
      width: 800,
      height: 800,
      hasAlpha: false,
    });
    const { data } = await image.raw().toBuffer({ resolveWithObject: true });
    expect([...data.subarray(0, 3)]).toEqual([0xec, 0xe4, 0xd3]);
  });

  it('AC-8 refuses a damaged file', async () => {
    for (const damaged of ['', 'not a picture', MADE_UP_STAMP.toString().slice(0, 200)]) {
      await expect(prepareStamp(Buffer.from(damaged))).rejects.toBeInstanceOf(Error);
    }
  });

  it('AC-8 has an unsigned stamp of the same size in the app', async () => {
    const { format, width, height, hasAlpha } = await sharp(unsignedStamp()).metadata();
    expect({ format, width, height, hasAlpha }).toEqual({
      format: 'png',
      width: 800,
      height: 800,
      hasAlpha: false,
    });
  });
});
