import { describe, expect, it } from 'vitest';
import { toPublicHotelCard, type HotelCardSource } from './public-hotels.logic.js';

function hotel(overrides: Partial<HotelCardSource> = {}): HotelCardSource {
  return {
    id: 'hotel-1',
    name: 'Eagle Nest',
    address: 'Duikar, Hunza',
    starRating: 4,
    amenities: ['Wi-Fi'],
    isPricePublic: true,
    destination: { id: 'destination-1', name: 'Hunza Valley', slug: 'hunza-valley' },
    images: [
      { id: 'image-2', url: 'https://cdn.example.com/second.jpg', sortOrder: 2, caption: 'View' },
      { id: 'image-1', url: 'https://cdn.example.com/first.jpg', sortOrder: 1, caption: null },
    ],
    roomTypes: [],
    ...overrides,
  };
}

describe('toPublicHotelCard', () => {
  it('returns the cover, images with captions and sorted room types', () => {
    const card = toPublicHotelCard(
      hotel({
        roomTypes: [
          {
            id: 'room-2',
            name: 'Suite',
            capacity: 4,
            rates: [{ pricePerNight: 20_000, validFrom: null, validTo: null }],
          },
          {
            id: 'room-1',
            name: 'Deluxe',
            capacity: 2,
            rates: [{ pricePerNight: 12_000, validFrom: null, validTo: null }],
          },
        ],
      }),
      '2026-11-09',
    );

    expect(card.coverImageUrl).toBe('https://cdn.example.com/first.jpg');
    expect(card.images).toEqual([
      { id: 'image-1', url: 'https://cdn.example.com/first.jpg', sortOrder: 1, caption: null },
      { id: 'image-2', url: 'https://cdn.example.com/second.jpg', sortOrder: 2, caption: 'View' },
    ]);
    expect(card.roomTypes).toEqual([
      { id: 'room-1', name: 'Deluxe', capacity: 2 },
      { id: 'room-2', name: 'Suite', capacity: 4 },
    ]);
    expect(card.startingPrice).toBe(12_000);
  });

  it('hides the starting price when the hotel price is not public', () => {
    const card = toPublicHotelCard(
      hotel({
        isPricePublic: false,
        roomTypes: [
          {
            id: 'room-1',
            name: 'Deluxe',
            capacity: 2,
            rates: [{ pricePerNight: 12_000, validFrom: null, validTo: null }],
          },
        ],
      }),
      '2026-11-09',
    );

    expect(card.startingPrice).toBeNull();
  });

  it('starts from the rate valid today, ignoring a dated rate that has ended', () => {
    const card = toPublicHotelCard(
      hotel({
        roomTypes: [
          {
            id: 'room-1',
            name: 'Deluxe',
            capacity: 2,
            rates: [
              {
                pricePerNight: 9_000,
                validFrom: new Date('2026-06-01T00:00:00.000Z'),
                validTo: new Date('2026-08-31T00:00:00.000Z'),
              },
              {
                pricePerNight: 11_000,
                validFrom: new Date('2026-11-01T00:00:00.000Z'),
                validTo: new Date('2027-02-28T00:00:00.000Z'),
              },
            ],
          },
        ],
      }),
      '2026-11-09',
    );

    expect(card.startingPrice).toBe(11_000);
  });
});
