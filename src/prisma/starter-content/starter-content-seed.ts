import { toPakistanDateOnly } from '../../common/listing/public-listing.logic.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { seedDestinations, type DestinationSeedResult } from './seed-destinations.js';
import { seedHotels, type HotelSeedResult } from './seed-hotels.js';
import { seedTrips, type TripSeedResult } from './seed-trips.js';
import { seedVehicles, type VehicleSeedResult } from './seed-vehicles.js';
import { buildRateWindow } from './starter-content.logic.js';

export interface StarterContentSummary {
  readonly destinations: number;
  readonly trips: number;
  readonly hotels: number;
  readonly vehicles: number;
  readonly images: number;
  readonly departures: number;
  readonly roomTypes: number;
}

function summarize(
  destinations: DestinationSeedResult,
  trips: TripSeedResult,
  hotels: HotelSeedResult,
  vehicles: VehicleSeedResult,
): StarterContentSummary {
  return {
    destinations: destinations.rows,
    trips: trips.rows,
    hotels: hotels.rows,
    vehicles: vehicles.rows,
    images: destinations.images + trips.images + hotels.images + vehicles.images,
    departures: trips.departures,
    roomTypes: hotels.roomTypes,
  };
}

/**
 * Fills the public website with linked starter content. The `now` argument is
 * injectable so tests can check the date rules; the CLI uses the real clock.
 */
export async function seedStarterContent(
  client: PrismaClient,
  now: Date = new Date(),
): Promise<StarterContentSummary> {
  const today = toPakistanDateOnly(now);
  const window = buildRateWindow(today);
  const destinations = await seedDestinations(client);
  const trips = await seedTrips(client, destinations.ids, today);
  const hotels = await seedHotels(client, destinations.ids, window);
  const vehicles = await seedVehicles(client, window);

  return summarize(destinations, trips, hotels, vehicles);
}
