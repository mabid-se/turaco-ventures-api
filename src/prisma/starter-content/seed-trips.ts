import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { seedId } from './seed-id.js';
import { addDaysToDateOnly, buildPlaceholderImages } from './starter-content.logic.js';
import type { SeedTrip } from './starter-content.types.js';
import { buildTripDays, TRIP_INCLUSIONS } from './trip-content.js';
import { TRIP_SEEDS } from './trips.data.js';
import { markdownToHtml } from '../../common/rich-text/rich-text.logic.js';

export interface TripSeedResult {
  readonly rows: number;
  readonly links: number;
  readonly images: number;
  readonly days: number;
  readonly stops: number;
  readonly inclusions: number;
  readonly departures: number;
}

function tripData(seed: SeedTrip) {
  return {
    title: seed.title,
    slug: seed.slug,
    categories: [...seed.categories],
    type: seed.type,
    durationDays: seed.durationDays,
    departureCities: [...seed.departureCities],
    scheduleLabel: seed.scheduleLabel,
    highlights: [...seed.highlights],
    description: markdownToHtml(seed.description),
    bestSeason: seed.bestSeason,
    cardNote: seed.cardNote,
    basePrice: seed.basePrice,
    isPricePublic: seed.isPricePublic,
    isFeatured: seed.isFeatured,
    isPublished: seed.isPublished,
    sortOrder: seed.sortOrder,
    deletedAt: null,
  };
}

function pushLinks(
  rows: Prisma.TripDestinationCreateManyInput[],
  seed: SeedTrip,
  destinationIds: Map<string, string>,
): void {
  const tripId = seedId('trip', seed.key);

  for (const destinationKey of seed.destinationKeys) {
    const destinationId = destinationIds.get(destinationKey);
    if (destinationId === undefined) {
      throw new Error(`Trip ${seed.key} references unknown destination ${destinationKey}`);
    }
    rows.push({
      id: seedId('trip-destination', `${seed.key}:${destinationKey}`),
      tripId,
      destinationId,
    });
  }
}

function pushImages(rows: Prisma.TripImageCreateManyInput[], tripId: string, seed: SeedTrip): void {
  for (const image of buildPlaceholderImages(`trip-${seed.key}`, seed.imageCount, seed.title)) {
    rows.push({
      id: seedId('trip-image', image.key),
      tripId,
      url: image.url,
      sortOrder: image.sortOrder,
      caption: image.caption,
    });
  }
}

function pushDays(
  rows: Prisma.TripDayCreateManyInput[],
  stopRows: Prisma.TripDayStopCreateManyInput[],
  tripId: string,
  seed: SeedTrip,
): void {
  for (const [position, day] of buildTripDays(seed).entries()) {
    const dayNumber = position + 1;
    const dayId = seedId('trip-day', `${seed.key}:${dayNumber}`);

    rows.push({
      id: dayId,
      tripId,
      dayNumber,
      title: day.title,
      details: markdownToHtml(day.details),
      meals: [...day.meals],
      overnightPlace: day.overnightPlace,
      travelTime: day.travelTime,
    });

    for (const [stopPosition, stop] of day.stops.entries()) {
      stopRows.push({
        id: seedId('trip-day-stop', `${seed.key}:${dayNumber}:${stopPosition}`),
        tripDayId: dayId,
        sortOrder: stopPosition,
        time: stop.time,
        label: stop.label,
      });
    }
  }
}

function pushInclusions(
  rows: Prisma.TripInclusionCreateManyInput[],
  tripId: string,
  seedKey: string,
): void {
  for (const [position, inclusion] of TRIP_INCLUSIONS.entries()) {
    rows.push({
      id: seedId('trip-inclusion', `${seedKey}:${position}`),
      tripId,
      text: inclusion.text,
      kind: inclusion.kind,
      sortOrder: position,
    });
  }
}

function pushDepartures(
  rows: Prisma.DepartureCreateManyInput[],
  seed: SeedTrip,
  today: string,
): void {
  const tripId = seedId('trip', seed.key);

  for (const offset of seed.departureOffsets) {
    rows.push({
      id: seedId('departure', `${seed.key}:${offset}`),
      tripId,
      startDate: new Date(`${addDaysToDateOnly(today, offset)}T00:00:00.000Z`),
      seatsTotal: seed.seatsTotal,
      seatsTaken: seed.seatsTaken,
      priceOverride: seed.departurePriceOverride,
      status: 'scheduled',
    });
  }
}

export async function seedTrips(
  client: PrismaClient,
  destinationIds: Map<string, string>,
  today: string,
): Promise<TripSeedResult> {
  const tripRows: Prisma.TripCreateManyInput[] = [];

  for (const seed of TRIP_SEEDS) {
    tripRows.push({ id: seedId('trip', seed.key), ...tripData(seed) });
  }

  await client.trip.createMany({ data: tripRows, skipDuplicates: true });

  const linkRows: Prisma.TripDestinationCreateManyInput[] = [];
  const imageRows: Prisma.TripImageCreateManyInput[] = [];
  const dayRows: Prisma.TripDayCreateManyInput[] = [];
  const stopRows: Prisma.TripDayStopCreateManyInput[] = [];
  const inclusionRows: Prisma.TripInclusionCreateManyInput[] = [];
  const departureRows: Prisma.DepartureCreateManyInput[] = [];

  for (const seed of TRIP_SEEDS) {
    const tripId = seedId('trip', seed.key);
    pushLinks(linkRows, seed, destinationIds);
    pushImages(imageRows, tripId, seed);
    pushDays(dayRows, stopRows, tripId, seed);
    pushInclusions(inclusionRows, tripId, seed.key);
    pushDepartures(departureRows, seed, today);
  }

  // Stops reference days, so the days must be committed before the stops are
  // inserted. Everything else can run in parallel after that.
  await client.tripDay.createMany({ data: dayRows, skipDuplicates: true });

  await Promise.all([
    client.tripDestination.createMany({ data: linkRows, skipDuplicates: true }),
    client.tripImage.createMany({ data: imageRows, skipDuplicates: true }),
    client.tripDayStop.createMany({ data: stopRows, skipDuplicates: true }),
    client.tripInclusion.createMany({ data: inclusionRows, skipDuplicates: true }),
    client.departure.createMany({ data: departureRows, skipDuplicates: true }),
  ]);

  return {
    rows: tripRows.length,
    links: linkRows.length,
    images: imageRows.length,
    days: dayRows.length,
    stops: stopRows.length,
    inclusions: inclusionRows.length,
    departures: departureRows.length,
  };
}
