import {
  buildFileUrl,
  buildUploadKey,
  extensionFor,
  galleryKeyOf,
  isUploadedFileUrl,
  maxBytesFor,
  receiptKeyOf,
  uploadLinkSeconds,
  MAX_UPLOAD_BYTES,
  UPLOAD_CONTENT_TYPES,
  UPLOAD_LINK_SECONDS,
  UPLOAD_PURPOSES,
  uploadExpiresAt,
} from './uploads.logic.js';

const ID = '7b0c1c3e-3f7a-4d8e-9a51-2f4b6c8d0e12';

describe('upload rules (M3-07)', () => {
  it('allows the four content purposes and three image types, up to 5 MB', () => {
    expect(UPLOAD_PURPOSES).toEqual(['destination', 'trip', 'hotel', 'vehicle']);
    expect(UPLOAD_CONTENT_TYPES).toEqual(['image/jpeg', 'image/png', 'image/webp']);
    expect(MAX_UPLOAD_BYTES).toBe(5_242_880);
    expect(UPLOAD_LINK_SECONDS).toBe(300);
  });

  it('picks the extension from the content type', () => {
    expect(extensionFor('image/jpeg')).toBe('jpg');
    expect(extensionFor('image/png')).toBe('png');
    expect(extensionFor('image/webp')).toBe('webp');
  });

  it('builds purpose/year/uuid.ext keys (AC-2)', () => {
    const key = buildUploadKey({
      purpose: 'trip',
      contentType: 'image/jpeg',
      now: new Date('2026-11-29T10:00:00.000Z'),
      id: ID,
    });

    expect(key).toBe(`trip/2026/${ID}.jpg`);
  });

  it('uses the UTC year, not the Pakistan one, on New Year night (AC-2)', () => {
    // 20:30 UTC on December 31st is already January 1st in Pakistan.
    const key = buildUploadKey({
      purpose: 'hotel',
      contentType: 'image/webp',
      now: new Date('2026-12-31T20:30:00.000Z'),
      id: ID,
    });

    expect(key).toBe(`hotel/2026/${ID}.webp`);
  });

  it('joins the public address and the key with one slash (AC-2)', () => {
    expect(buildFileUrl('https://images.example.com', 'trip/2026/a.jpg')).toBe(
      'https://images.example.com/trip/2026/a.jpg',
    );
    expect(buildFileUrl('https://images.example.com/', 'trip/2026/a.jpg')).toBe(
      'https://images.example.com/trip/2026/a.jpg',
    );
  });

  it('expires 5 minutes after the request (AC-3)', () => {
    expect(uploadExpiresAt(new Date('2026-11-29T10:00:00.000Z')).toISOString()).toBe(
      '2026-11-29T10:05:00.000Z',
    );
  });

  it('M6-02 AC-9 builds expense receipt keys and recognises our own receipt addresses', () => {
    const key = buildUploadKey({
      purpose: 'expense',
      contentType: 'image/png',
      now: new Date('2026-12-05T10:00:00.000Z'),
      id: ID,
    });
    expect(key).toBe(`expense/2026/${ID}.png`);

    const base = 'https://images.example.com/';
    expect(isUploadedFileUrl(base, 'expense', `https://images.example.com/${key}`)).toBe(true);
    expect(
      isUploadedFileUrl(base, 'expense', `https://images.example.com/trip/2026/${ID}.jpg`),
    ).toBe(false);
    expect(isUploadedFileUrl(base, 'expense', `https://evil.example.com/${key}`)).toBe(false);
    expect(isUploadedFileUrl(base, 'expense', `https://images.example.com/${key}?x=1`)).toBe(false);
    expect(
      isUploadedFileUrl(base, 'expense', 'https://images.example.com/expense/2026/a.jpg'),
    ).toBe(false);
  });
});

describe('gallery uploads (M9-04 AC-3) and receipt addresses (M9-09)', () => {
  it('takes a video up to 50 MB with a 30-minute link; photos stay at 5 MB and 5 minutes', () => {
    expect(maxBytesFor('video/mp4')).toBe(50 * 1024 * 1024);
    expect(maxBytesFor('image/webp')).toBe(MAX_UPLOAD_BYTES);
    expect(uploadLinkSeconds('video/mp4')).toBe(1800);
    expect(uploadLinkSeconds('image/jpeg')).toBe(300);
    expect(extensionFor('video/mp4')).toBe('mp4');
  });

  it('reads the key of a gallery upload, and of nothing else', () => {
    const base = 'https://images.example.com';
    expect(galleryKeyOf(base, `${base}/gallery/2026/${ID}.mp4`)).toBe(`gallery/2026/${ID}.mp4`);
    for (const url of [
      `${base}/expense/2026/${ID}.jpg`,
      `${base}/trip/2026/${ID}.jpg`,
      `${base}/gallery/2026/../${ID}.jpg`,
      `https://evil.example.com/gallery/2026/${ID}.jpg`,
    ]) {
      expect(galleryKeyOf(base, url)).toBeNull();
    }
  });

  it('reads the same key from the old and the private receipt address', () => {
    const key = `expense/2026/${ID}.png`;
    expect(receiptKeyOf(`https://images.example.com/${key}`)).toBe(key);
    expect(receiptKeyOf(`https://account.r2.cloudflarestorage.com/receipts/${key}`)).toBe(key);
    expect(receiptKeyOf(`https://images.example.com/trip/2026/${ID}.png`)).toBeNull();
  });
});
