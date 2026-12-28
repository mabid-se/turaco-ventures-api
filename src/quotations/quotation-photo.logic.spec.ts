import { describe, expect, it } from 'vitest';
import { chooseHeaderPhoto, type HeaderPhotoSource } from './quotation-photo.logic.js';

const OWN = 'https://images.turaco.example';

function source(overrides: Partial<HeaderPhotoSource> = {}): HeaderPhotoSource {
  return {
    trip: { images: [`${OWN}/trip/1.jpg`], destinationImages: [`${OWN}/destination/1.jpg`] },
    requestedTrip: {
      images: [`${OWN}/trip/asked.jpg`],
      destinationImages: [`${OWN}/destination/asked-trip.jpg`],
    },
    requestedDestinationImages: [`${OWN}/destination/asked.jpg`],
    hotelImages: [`${OWN}/hotel/1.jpg`],
    vehicleImages: [`${OWN}/vehicle/1.jpg`],
    ...overrides,
  };
}

const EMPTY: HeaderPhotoSource = {
  trip: null,
  requestedTrip: null,
  requestedDestinationImages: [],
  hotelImages: [],
  vehicleImages: [],
};

describe('M9-10 header photo choice (AC-10)', () => {
  it('goes trip, its destination, asked destination, hotel, vehicle, then none', () => {
    const steps: Array<[Partial<HeaderPhotoSource>, string | null]> = [
      [{}, 'trip/1.jpg'],
      [
        { trip: { images: [], destinationImages: [`${OWN}/destination/1.jpg`] } },
        'destination/1.jpg',
      ],
      [{ trip: { images: [], destinationImages: [] } }, 'destination/asked.jpg'],
      [{ trip: null }, 'trip/asked.jpg'],
      [{ trip: null, requestedTrip: null }, 'destination/asked.jpg'],
      [{ trip: null, requestedTrip: null, requestedDestinationImages: [] }, 'hotel/1.jpg'],
    ];
    for (const [overrides, expected] of steps) {
      expect(chooseHeaderPhoto(source(overrides), OWN)).toBe(`${OWN}/${expected}`);
    }
    expect(chooseHeaderPhoto({ ...EMPTY, vehicleImages: [`${OWN}/vehicle/1.jpg`] }, OWN)).toBe(
      `${OWN}/vehicle/1.jpg`,
    );
    expect(chooseHeaderPhoto(EMPTY, OWN)).toBeNull();
  });

  it('skips every address that is not in our own storage', () => {
    const outside = [
      'https://evil.example/a.jpg',
      `${OWN}.evil.example/a.jpg`,
      'https://images.turaco.example@evil.example/a.jpg',
      'http://images.turaco.example/a.jpg',
      'http://169.254.169.254/latest',
      'not a url',
    ];
    expect(chooseHeaderPhoto({ ...EMPTY, hotelImages: outside }, OWN)).toBeNull();
    expect(
      chooseHeaderPhoto({ ...EMPTY, hotelImages: [...outside, `${OWN}/hotel/2.jpg`] }, `${OWN}/`),
    ).toBe(`${OWN}/hotel/2.jpg`);
  });

  it('respects a folder in the storage address', () => {
    const base = 'https://cdn.example/turaco';
    const pick = (url: string) => chooseHeaderPhoto({ ...EMPTY, hotelImages: [url] }, base);
    expect(pick(`${base}/hotel/1.jpg`)).toBe(`${base}/hotel/1.jpg`);
    expect(pick('https://cdn.example/turaco-other/1.jpg')).toBeNull();
    expect(pick(`${base}/../secret.jpg`)).toBeNull();
  });

  it('answers none when storage is not set up', () => {
    expect(chooseHeaderPhoto(source(), undefined)).toBeNull();
  });
});
