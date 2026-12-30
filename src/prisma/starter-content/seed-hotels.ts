import { pickFreeSlug, slugOrWord } from '../../common/slug/slug.logic.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { HOTEL_SEEDS } from './hotels.data.js';
import { seedId } from './seed-id.js';
import type { RateWindow } from './starter-content.logic.js';
import { buildPlaceholderImages } from './starter-content.logic.js';
import type { SeedHotel } from './starter-content.types.js';

export interface HotelSeedResult {
  readonly rows: number;
  readonly images: number;
  readonly roomTypes: number;
  readonly rates: number;
}

function hotelData(seed: SeedHotel) {
  return {
    name: seed.name,
    address: seed.address,
    starRating: seed.starRating,
    amenities: [...seed.amenities],
    isPublished: seed.isPublished,
    isPricePublic: seed.isPricePublic,
    deletedAt: null,
  };
}

function pushImages(
  rows: Prisma.HotelImageCreateManyInput[],
  hotelId: string,
  seed: SeedHotel,
): void {
  for (const image of buildPlaceholderImages(`hotel-${seed.key}`, seed.imageCount, seed.name)) {
    rows.push({
      id: seedId('hotel-image', image.key),
      hotelId,
      url: image.url,
      sortOrder: image.sortOrder,
      caption: image.caption,
    });
  }
}

function pushRoomTypes(
  rows: Prisma.HotelRoomTypeCreateManyInput[],
  hotelId: string,
  seed: SeedHotel,
): void {
  for (const room of seed.roomTypes) {
    rows.push({
      id: seedId('hotel-room-type', `${seed.key}:${room.key}`),
      hotelId,
      name: room.name,
      capacity: room.capacity,
    });
  }
}

function pushRates(
  rows: Prisma.HotelRateCreateManyInput[],
  seed: SeedHotel,
  window: RateWindow,
): void {
  const validFrom = new Date(`${window.validFrom}T00:00:00.000Z`);
  const validTo = new Date(`${window.validTo}T00:00:00.000Z`);

  for (const room of seed.roomTypes) {
    rows.push({
      id: seedId('hotel-rate', `${seed.key}:${room.key}`),
      roomTypeId: seedId('hotel-room-type', `${seed.key}:${room.key}`),
      pricePerNight: room.pricePerNight,
      validFrom,
      validTo,
      seasonLabel: room.seasonLabel,
    });
  }
}

export async function seedHotels(
  client: PrismaClient,
  destinationIds: Map<string, string>,
  window: RateWindow,
): Promise<HotelSeedResult> {
  // Rows from an earlier run are skipped by id and keep their slug (M9-02).
  const saved = await client.hotel.findMany({ select: { slug: true } });
  const takenSlugs = saved.map((row) => row.slug);
  const hotelRows: Prisma.HotelCreateManyInput[] = [];

  for (const seed of HOTEL_SEEDS) {
    const destinationId = destinationIds.get(seed.destinationKey);
    if (destinationId === undefined) {
      throw new Error(`Hotel ${seed.key} references unknown destination ${seed.destinationKey}`);
    }
    const slug = pickFreeSlug(slugOrWord(seed.name, 'hotel'), takenSlugs);
    takenSlugs.push(slug);
    hotelRows.push({ id: seedId('hotel', seed.key), slug, destinationId, ...hotelData(seed) });
  }

  await client.hotel.createMany({ data: hotelRows, skipDuplicates: true });

  const imageRows: Prisma.HotelImageCreateManyInput[] = [];
  const roomTypeRows: Prisma.HotelRoomTypeCreateManyInput[] = [];

  for (const seed of HOTEL_SEEDS) {
    const hotelId = seedId('hotel', seed.key);
    pushImages(imageRows, hotelId, seed);
    pushRoomTypes(roomTypeRows, hotelId, seed);
  }

  await Promise.all([
    client.hotelImage.createMany({ data: imageRows, skipDuplicates: true }),
    client.hotelRoomType.createMany({ data: roomTypeRows, skipDuplicates: true }),
  ]);

  const rateRows: Prisma.HotelRateCreateManyInput[] = [];
  for (const seed of HOTEL_SEEDS) {
    pushRates(rateRows, seed, window);
  }

  await client.hotelRate.createMany({ data: rateRows, skipDuplicates: true });

  return {
    rows: hotelRows.length,
    images: imageRows.length,
    roomTypes: roomTypeRows.length,
    rates: rateRows.length,
  };
}
