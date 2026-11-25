import type { SeedTrip, SeedTripDay, SeedTripInclusion } from './starter-content.types.js';

/**
 * Shared itinerary shape for the demo trips. It keeps the detail pages useful
 * without repeating five near-identical day objects for every trip.
 */
export function buildTripDays(trip: SeedTrip): SeedTripDay[] {
  const startCity = trip.departureCities[0] ?? 'Islamabad';
  return Array.from({ length: trip.durationDays }, (_, position) => {
    const dayNumber = position + 1;
    const isFirst = dayNumber === 1;
    const isLast = dayNumber === trip.durationDays;

    if (isFirst) {
      return {
        title: `Depart from ${startCity}`,
        details: `Meet the group in ${startCity} and travel towards ${trip.overnightPlace} with rest stops on the way.`,
        meals: ['breakfast'],
        overnightPlace: trip.overnightPlace,
        travelTime: '6-8 hours',
        stops: [
          { time: '07:00', label: `Depart from ${startCity}` },
          { time: '11:00', label: 'Rest stop on the way' },
          { time: '17:00', label: `Arrive in ${trip.overnightPlace}` },
        ],
      };
    }

    if (isLast) {
      return {
        title: 'Return journey',
        details: `Drive back to ${startCity} with photo stops and a lunch break.`,
        meals: ['breakfast'],
        overnightPlace: startCity,
        travelTime: '6-8 hours',
        stops: [
          { time: '08:00', label: 'Breakfast and check-out' },
          { time: '10:00', label: `Drive back to ${startCity}` },
          { time: '17:00', label: `Arrive in ${startCity}` },
        ],
      };
    }

    const highlight = trip.highlights[position - 1] ?? trip.overnightPlace;
    return {
      title: highlight,
      details: `Explore ${highlight} and nearby viewpoints, then return to ${trip.overnightPlace} for the night.`,
      meals: ['breakfast', 'dinner'],
      overnightPlace: trip.overnightPlace,
      travelTime: '2-4 hours',
      stops: [
        { time: '08:00', label: 'Breakfast at the hotel' },
        { time: '10:00', label: `Explore ${highlight}` },
        { time: '18:00', label: `Return to ${trip.overnightPlace}` },
      ],
    };
  });
}

/** The same inclusions and exclusions apply to every demo package. */
export const TRIP_INCLUSIONS: readonly SeedTripInclusion[] = [
  { text: 'Private transport from the start city', kind: 'included' },
  { text: 'Hotel accommodation on a sharing basis', kind: 'included' },
  { text: 'Breakfast and dinner as per itinerary', kind: 'included' },
  { text: 'Personal expenses and entry tickets', kind: 'excluded' },
  { text: 'Lunch, mineral water and tips', kind: 'excluded' },
];
