import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../config/app-config.service.js';
import { defaultHeaderPhoto } from '../pdf/header-photo.js';
import { QuotationPhotoService, tripPhotoRow } from './quotation-photo.service.js';

const OWN = 'https://images.turaco.example';

describe('M9-11 header photo of a trip run without a quotation', () => {
  const photos = new QuotationPhotoService({ storage: { publicUrl: OWN } } as AppConfigService);
  afterEach(() => vi.restoreAllMocks());

  it("asks for its trip's photo, and uses our own when that fails", async () => {
    const asked = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    const trip = { images: [{ url: `${OWN}/trip/1.jpg` }], destinations: [] };
    expect(await photos.load(tripPhotoRow(trip))).toBe(defaultHeaderPhoto());
    expect(asked).toHaveBeenCalledWith(`${OWN}/trip/1.jpg`, expect.anything());
  });

  it('uses our own photo when the run has no trip', async () => {
    const asked = vi.spyOn(globalThis, 'fetch');
    expect(await photos.load(tripPhotoRow(null))).toBe(defaultHeaderPhoto());
    expect(asked).not.toHaveBeenCalled();
  });
});
