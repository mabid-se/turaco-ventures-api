import type { DestinationRegion, PrismaClient } from '../../src/generated/prisma/client.js';

/**
 * Small builders for public content tests. Each call gets a unique slug so a
 * test can create several rows without thinking about collisions.
 */

let counter = 0;

function nextNumber(): number {
  counter += 1;
  return counter;
}

export interface DestinationOverrides {
  name?: string;
  slug?: string;
  region?: DestinationRegion;
  summary?: string;
  description?: string;
  bestSeason?: string | null;
  travelTips?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  isFeatured?: boolean;
  isPublished?: boolean;
  sortOrder?: number;
  deletedAt?: Date | null;
}

export async function createDestination(
  prisma: PrismaClient,
  overrides: DestinationOverrides = {},
) {
  const number = nextNumber();

  const defaults = {
    name: `Destination ${number}`,
    slug: `destination-${number}`,
    region: 'gilgit_baltistan' as DestinationRegion,
    summary: `Short summary ${number}`,
    description: `Long description ${number}`,
    bestSeason: null,
    travelTips: null,
    latitude: null,
    longitude: null,
    isFeatured: false,
    isPublished: true,
    sortOrder: 0,
    deletedAt: null,
  };

  return prisma.destination.create({ data: { ...defaults, ...overrides } });
}

export async function createDestinationImage(
  prisma: PrismaClient,
  destinationId: string,
  url: string,
  sortOrder = 0,
) {
  return prisma.destinationImage.create({ data: { destinationId, url, sortOrder } });
}

export async function createAttraction(
  prisma: PrismaClient,
  destinationId: string,
  overrides: { name?: string; description?: string; imageUrl?: string | null } = {},
) {
  const number = nextNumber();

  const defaults = {
    destinationId,
    name: `Attraction ${number}`,
    description: `Attraction description ${number}`,
    imageUrl: null,
  };

  return prisma.attraction.create({ data: { ...defaults, ...overrides } });
}

export interface HotelOverrides {
  name?: string;
  address?: string;
  starRating?: number | null;
  amenities?: string[];
  isPublished?: boolean;
  isPricePublic?: boolean;
  deletedAt?: Date | null;
}

export async function createHotel(
  prisma: PrismaClient,
  destinationId: string,
  overrides: HotelOverrides = {},
) {
  const number = nextNumber();

  const defaults = {
    destinationId,
    name: `Hotel ${number}`,
    address: `Address ${number}`,
    starRating: null,
    amenities: [] as string[],
    isPublished: true,
    isPricePublic: false,
    deletedAt: null,
  };

  return prisma.hotel.create({ data: { ...defaults, ...overrides } });
}

export async function createHotelImage(
  prisma: PrismaClient,
  hotelId: string,
  url: string,
  sortOrder = 0,
) {
  return prisma.hotelImage.create({ data: { hotelId, url, sortOrder } });
}
