import {
  addressesIn,
  buildUseIndex,
  fileKeyOf,
  fileUrlOf,
  inUseMessage,
  mediaTypeOf,
  type PageUse,
} from './media.logic.js';

const HUNZA: PageUse = {
  kind: 'destination',
  name: 'Hunza Valley',
  path: '/admin/destinations/hunza',
  isArchived: false,
};
const SKARDU: PageUse = {
  kind: 'trip',
  name: 'Skardu 5 days',
  path: '/admin/trips/skardu',
  isArchived: true,
};

describe('gallery rules (M9-04)', () => {
  it('AC-1, AC-9 lists photos and MP4 videos, never receipts or other files', () => {
    expect(mediaTypeOf('trip/2026/a.jpg')).toBe('photo');
    expect(mediaTypeOf('by hand.JPEG')).toBe('photo');
    expect(mediaTypeOf('gallery/2026/a.mp4')).toBe('video');
    for (const key of ['expense/2026/a.jpg', 'notes.pdf', 'trip/', 'jpg', '']) {
      expect(mediaTypeOf(key)).toBeNull();
    }
  });

  it('turns a key into an address and back, also with spaces and signs', () => {
    const base = 'https://images.example.com';
    for (const key of ['trip/2026/a.jpg', 'Hunza & Nagar #1.jpg', '100%.png']) {
      expect(fileKeyOf(fileUrlOf(base, key))).toBe(key);
    }
    expect(fileUrlOf(base, 'a b.jpg')).toBe('https://images.example.com/a%20b.jpg');
    expect(fileKeyOf('not an address')).toBeNull();
    expect(fileKeyOf('https://images.example.com/%E0%A4%A.jpg')).toBeNull();
  });

  it('AC-4 finds the addresses inside a text', () => {
    const html =
      '<p>See <a href="https://i.example.com/v.mp4">it</a></p><img src="https://i.example.com/a.jpg" alt="x">';
    expect(addressesIn(html)).toEqual([
      'https://i.example.com/v.mp4',
      'https://i.example.com/a.jpg',
    ]);
    expect(addressesIn('no photos')).toEqual([]);
  });

  it('AC-4 names each page once per file, whatever the host', () => {
    const index = buildUseIndex([
      { url: 'https://images.example.com/trip/2026/a.jpg', page: HUNZA },
      { url: 'https://old-host.example.com/trip/2026/a.jpg', page: HUNZA },
      { url: 'https://images.example.com/trip/2026/a.jpg', page: SKARDU },
      { url: 'nonsense', page: SKARDU },
    ]);
    expect([...index]).toEqual([['trip/2026/a.jpg', [HUNZA, SKARDU]]]);
  });

  it('AC-8 names the pages, at most five', () => {
    expect(inUseMessage([HUNZA, SKARDU])).toBe(
      'This file is used on: Hunza Valley, Skardu 5 days (archived)',
    );
    const many = Array.from({ length: 7 }, (_, n) => ({ ...HUNZA, name: `Page ${n}` }));
    expect(inUseMessage(many)).toBe(
      'This file is used on: Page 0, Page 1, Page 2, Page 3, Page 4 and 2 more',
    );
  });
});
