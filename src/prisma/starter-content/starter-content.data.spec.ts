import { describe, expect, it } from 'vitest';
import { DESTINATION_SEEDS } from './destinations.data.js';
import { HOTEL_SEEDS } from './hotels.data.js';
import { buildSeasonMonths } from './starter-content.logic.js';
import { buildTripDays } from './trip-content.js';
import { TRIP_SEEDS } from './trips.data.js';
import { VEHICLE_SEEDS } from './vehicles.data.js';

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

describe('starter content data', () => {
  it('gives every seeded destination twelve season months and a travel tips list', () => {
    for (const destination of DESTINATION_SEEDS) {
      const months = buildSeasonMonths(destination.bestMonths);

      expect(months).toHaveLength(12);
      expect(destination.travelTips.length).toBeGreaterThan(0);
      expect(destination.bestMonths.length).toBeGreaterThan(0);
    }
  });

  it('gives every seeded trip day at least one timed stop', () => {
    for (const trip of TRIP_SEEDS) {
      const days = buildTripDays(trip);

      expect(days.length).toBe(trip.durationDays);
      for (const day of days) {
        expect(day.stops.length).toBeGreaterThan(0);
        for (const stop of day.stops) {
          expect(stop.time).toMatch(HH_MM);
          expect(stop.label.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('keeps every seeded hotel and vehicle for the seed image rules', () => {
    expect(HOTEL_SEEDS.every((hotel) => hotel.imageCount >= 3)).toBe(true);
    expect(VEHICLE_SEEDS.every((vehicle) => vehicle.imageCount >= 3)).toBe(true);
  });
});
