import type {
  DepartureStatus,
  DestinationRegion,
  Prisma,
  PrismaClient,
  SeasonMonthState,
  TripCategory,
  TripInclusionKind,
  TripMeal,
  TripType,
  VehicleType,
} from '../../src/generated/prisma/client.js';

/**
 * Small builders for public content tests. Each call gets a unique slug so a
 * test can create several rows without thinking about collisions.
 */

let counter = 0;

function nextNumber(): number {
  counter += 1;
  return counter;
}

/** A unique `TR-`, `BR-` or `EX-` number; year `0001` never clashes with a real one (M9-02). */
export function testNumber(prefix: 'TR' | 'BR' | 'EX'): string {
  return `${prefix}-0001-${String(nextNumber()).padStart(4, '0')}`;
}

export interface DestinationOverrides {
  name?: string;
  slug?: string;
  region?: DestinationRegion;
  summary?: string;
  description?: string;
  bestSeason?: string | null;
  seasonMonths?: SeasonMonthState[];
  travelTips?: string[];
  latitude?: number | null;
  longitude?: number | null;
  isFeatured?: boolean;
  isPublished?: boolean;
  sortOrder?: number;
  deletedAt?: Date | null;
  /** M3-11: the staff member who added it; null for older items. */
  createdById?: string | null;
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
    seasonMonths: Array.from({ length: 12 }, () => 'possible' as SeasonMonthState),
    travelTips: [] as string[],
    latitude: null,
    longitude: null,
    isFeatured: false,
    isPublished: true,
    sortOrder: 0,
    deletedAt: null,
  };

  return prisma.destination.create({ data: { ...defaults, ...overrides } });
}

export interface ImageOptions {
  sortOrder?: number;
  caption?: string | null;
}

export async function createDestinationImage(
  prisma: PrismaClient,
  destinationId: string,
  url: string,
  options: ImageOptions = {},
) {
  return prisma.destinationImage.create({
    data: {
      destinationId,
      url,
      sortOrder: options.sortOrder ?? 0,
      caption: options.caption ?? null,
    },
  });
}

export async function createAttraction(
  prisma: PrismaClient,
  destinationId: string,
  overrides: {
    name?: string;
    description?: string;
    imageUrl?: string | null;
    sortOrder?: number;
  } = {},
) {
  const number = nextNumber();

  const defaults = {
    destinationId,
    name: `Attraction ${number}`,
    description: `Attraction description ${number}`,
    imageUrl: null,
    sortOrder: 0,
  };

  return prisma.attraction.create({ data: { ...defaults, ...overrides } });
}

export interface HotelOverrides {
  name?: string;
  slug?: string;
  address?: string;
  starRating?: number | null;
  amenities?: string[];
  isPublished?: boolean;
  isPricePublic?: boolean;
  deletedAt?: Date | null;
  /** M3-11: the staff member who added it; null for older items. */
  createdById?: string | null;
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
    slug: `hotel-${number}`,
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
  options: ImageOptions = {},
) {
  return prisma.hotelImage.create({
    data: {
      hotelId,
      url,
      sortOrder: options.sortOrder ?? 0,
      caption: options.caption ?? null,
    },
  });
}

export interface HotelRoomTypeOverrides {
  name?: string;
  capacity?: number;
  deletedAt?: Date | null;
}

export async function createHotelRoomType(
  prisma: PrismaClient,
  hotelId: string,
  overrides: HotelRoomTypeOverrides = {},
) {
  const number = nextNumber();

  const defaults = {
    hotelId,
    name: `Room ${number}`,
    capacity: 2,
    deletedAt: null,
  };

  return prisma.hotelRoomType.create({ data: { ...defaults, ...overrides } });
}

export interface HotelRateOverrides {
  pricePerNight?: number;
  validFrom?: Date | null;
  validTo?: Date | null;
  seasonLabel?: string | null;
}

export async function createHotelRate(
  prisma: PrismaClient,
  roomTypeId: string,
  overrides: HotelRateOverrides = {},
) {
  const defaults = {
    roomTypeId,
    pricePerNight: 12_000,
    validFrom: null,
    validTo: null,
    seasonLabel: null,
  };

  return prisma.hotelRate.create({ data: { ...defaults, ...overrides } });
}

export interface VehicleOverrides {
  name?: string;
  slug?: string;
  type?: VehicleType;
  capacity?: number;
  description?: string;
  features?: string[];
  isPublished?: boolean;
  isPricePublic?: boolean;
  deletedAt?: Date | null;
  /** M3-11: the staff member who added it; null for older items. */
  createdById?: string | null;
}

export async function createVehicle(prisma: PrismaClient, overrides: VehicleOverrides = {}) {
  const number = nextNumber();

  const defaults = {
    name: `Vehicle ${number}`,
    slug: `vehicle-${number}`,
    type: 'car' as VehicleType,
    capacity: 4,
    description: `Vehicle description ${number}`,
    features: [] as string[],
    isPublished: true,
    isPricePublic: false,
    deletedAt: null,
  };

  return prisma.vehicle.create({ data: { ...defaults, ...overrides } });
}

export async function createVehicleImage(
  prisma: PrismaClient,
  vehicleId: string,
  url: string,
  options: ImageOptions = {},
) {
  return prisma.vehicleImage.create({
    data: {
      vehicleId,
      url,
      sortOrder: options.sortOrder ?? 0,
      caption: options.caption ?? null,
    },
  });
}

export interface VehicleRateOverrides {
  pricePerDay?: number;
  validFrom?: Date | null;
  validTo?: Date | null;
  seasonLabel?: string | null;
}

export async function createVehicleRate(
  prisma: PrismaClient,
  vehicleId: string,
  overrides: VehicleRateOverrides = {},
) {
  const defaults = {
    vehicleId,
    pricePerDay: 15_000,
    validFrom: null,
    validTo: null,
    seasonLabel: null,
  };

  return prisma.vehicleRate.create({ data: { ...defaults, ...overrides } });
}

export interface TripOverrides {
  title?: string;
  slug?: string;
  categories?: TripCategory[];
  type?: TripType;
  durationDays?: number;
  departureCities?: string[];
  scheduleLabel?: string | null;
  highlights?: string[];
  description?: string;
  bestSeason?: string | null;
  cardNote?: string | null;
  basePrice?: number;
  isPricePublic?: boolean;
  isFeatured?: boolean;
  isPublished?: boolean;
  sortOrder?: number;
  deletedAt?: Date | null;
  /** M3-11: the staff member who added it; null for older items. */
  createdById?: string | null;
}

export async function createTrip(prisma: PrismaClient, overrides: TripOverrides = {}) {
  const number = nextNumber();

  const defaults = {
    title: `Trip ${number}`,
    slug: `trip-${number}`,
    categories: ['families'] as TripCategory[],
    type: 'scheduled' as TripType,
    durationDays: 3,
    departureCities: ['Islamabad'],
    scheduleLabel: null,
    highlights: [] as string[],
    description: `Trip description ${number}`,
    bestSeason: null,
    cardNote: null,
    basePrice: 50_000,
    isPricePublic: true,
    isFeatured: false,
    isPublished: true,
    sortOrder: 0,
    deletedAt: null,
  };

  return prisma.trip.create({ data: { ...defaults, ...overrides } });
}

export async function linkTripDestination(
  prisma: PrismaClient,
  tripId: string,
  destinationId: string,
) {
  return prisma.tripDestination.create({ data: { tripId, destinationId } });
}

export async function createTripImage(
  prisma: PrismaClient,
  tripId: string,
  url: string,
  options: ImageOptions = {},
) {
  return prisma.tripImage.create({
    data: {
      tripId,
      url,
      sortOrder: options.sortOrder ?? 0,
      caption: options.caption ?? null,
    },
  });
}

export interface TripDayOverrides {
  dayNumber?: number;
  title?: string;
  details?: string;
  meals?: TripMeal[];
  overnightPlace?: string | null;
  travelTime?: string | null;
}

export async function createTripDay(
  prisma: PrismaClient,
  tripId: string,
  overrides: TripDayOverrides = {},
) {
  const number = nextNumber();

  const defaults = {
    tripId,
    dayNumber: 1,
    title: `Day ${number}`,
    details: `Day details ${number}`,
    meals: [] as TripMeal[],
    overnightPlace: null,
    travelTime: null,
  };

  return prisma.tripDay.create({ data: { ...defaults, ...overrides } });
}

export interface TripDayStopOverrides {
  time?: string;
  label?: string;
  sortOrder?: number;
}

export async function createTripDayStop(
  prisma: PrismaClient,
  tripDayId: string,
  overrides: TripDayStopOverrides = {},
) {
  const number = nextNumber();

  const defaults = {
    tripDayId,
    time: '09:00',
    label: `Stop ${number}`,
    sortOrder: 0,
  };

  return prisma.tripDayStop.create({ data: { ...defaults, ...overrides } });
}

export interface TripInclusionOverrides {
  text?: string;
  kind?: TripInclusionKind;
  sortOrder?: number;
}

export async function createTripInclusion(
  prisma: PrismaClient,
  tripId: string,
  overrides: TripInclusionOverrides = {},
) {
  const number = nextNumber();

  const defaults = {
    tripId,
    text: `Inclusion ${number}`,
    kind: 'included' as TripInclusionKind,
    sortOrder: 0,
  };

  return prisma.tripInclusion.create({ data: { ...defaults, ...overrides } });
}

export interface DepartureOverrides {
  startDate?: Date;
  seatsTotal?: number;
  seatsTaken?: number;
  priceOverride?: number | null;
  status?: DepartureStatus;
}

export async function createDeparture(
  prisma: PrismaClient,
  tripId: string,
  overrides: DepartureOverrides = {},
) {
  const defaults = {
    tripId,
    startDate: new Date('2027-03-15T00:00:00.000Z'),
    seatsTotal: 20,
    seatsTaken: 0,
    priceOverride: null,
    status: 'scheduled' as DepartureStatus,
  };

  return prisma.departure.create({ data: { ...defaults, ...overrides } });
}

/** A lead row for duplicate-check setup; public tests usually create one over HTTP. */
export async function createLead(
  prisma: PrismaClient,
  overrides: Partial<Prisma.LeadUncheckedCreateInput> = {},
) {
  const number = nextNumber();
  const defaults = {
    // Period `0001` never clashes with a real month; tests that need a number pass one.
    leadNumber: `TV 0001.${number}`,
    name: `Lead ${number}`,
    phone: `+92300${String(1_000_000 + number).slice(-7)}`,
    preferredContact: 'whatsapp' as const,
    requestType: 'trip' as const,
    source: 'website' as const,
    status: 'new' as const,
    adults: 1,
    children: 0,
  };

  return prisma.lead.create({ data: { ...defaults, ...overrides } });
}

export async function createLeadItem(
  prisma: PrismaClient,
  leadId: string,
  overrides: Partial<Prisma.LeadItemUncheckedCreateInput> = {},
) {
  const defaults = {
    leadId,
    kind: 'hotel' as const,
  };

  return prisma.leadItem.create({ data: { ...defaults, ...overrides } });
}

export async function createLeadNote(
  prisma: PrismaClient,
  leadId: string,
  overrides: Partial<Prisma.LeadNoteUncheckedCreateInput> = {},
) {
  const defaults = {
    leadId,
    text: 'Follow up with the customer.',
  };

  return prisma.leadNote.create({ data: { ...defaults, ...overrides } });
}
