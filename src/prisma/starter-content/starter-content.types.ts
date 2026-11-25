import type {
  DestinationRegion,
  TripCategory,
  TripInclusionKind,
  TripMeal,
  TripType,
  VehicleType,
} from '../../generated/prisma/client.js';

export interface SeedAttraction {
  readonly key: string;
  readonly name: string;
  readonly description: string;
}

export interface SeedDestination {
  readonly key: string;
  readonly name: string;
  readonly slug: string;
  readonly region: DestinationRegion;
  readonly summary: string;
  readonly description: string;
  /** 1 = January. The other months are seeded as `possible`. */
  readonly bestMonths: readonly number[];
  readonly travelTips: readonly string[];
  readonly latitude: number;
  readonly longitude: number;
  readonly isFeatured: boolean;
  readonly isPublished: boolean;
  readonly sortOrder: number;
  readonly imageCount: number;
  readonly attractions: readonly SeedAttraction[];
}

export interface SeedTripDayStop {
  readonly time: string;
  readonly label: string;
}

export interface SeedTripDay {
  readonly title: string;
  readonly details: string;
  readonly meals: readonly TripMeal[];
  readonly overnightPlace: string;
  readonly travelTime: string | null;
  readonly stops: readonly SeedTripDayStop[];
}

export interface SeedTripInclusion {
  readonly text: string;
  readonly kind: TripInclusionKind;
}

export interface SeedTrip {
  readonly key: string;
  readonly title: string;
  readonly slug: string;
  readonly categories: readonly TripCategory[];
  readonly type: TripType;
  readonly durationDays: number;
  /** Pickup cities in order; the first is where day 1 starts. */
  readonly departureCities: readonly string[];
  readonly scheduleLabel: string;
  readonly highlights: readonly string[];
  readonly description: string;
  readonly bestSeason: string;
  readonly cardNote: string | null;
  readonly basePrice: number;
  readonly isPricePublic: boolean;
  readonly isFeatured: boolean;
  readonly isPublished: boolean;
  readonly sortOrder: number;
  readonly destinationKeys: readonly string[];
  readonly overnightPlace: string;
  readonly imageCount: number;
  readonly departureOffsets: readonly number[];
  readonly seatsTotal: number;
  readonly seatsTaken: number;
  readonly departurePriceOverride: number | null;
}

export interface SeedRoomType {
  readonly key: string;
  readonly name: string;
  readonly capacity: number;
  readonly pricePerNight: number;
  readonly seasonLabel: string;
}

export interface SeedHotel {
  readonly key: string;
  readonly name: string;
  readonly destinationKey: string;
  readonly address: string;
  readonly starRating: number;
  readonly amenities: readonly string[];
  readonly isPublished: boolean;
  readonly isPricePublic: boolean;
  readonly imageCount: number;
  readonly roomTypes: readonly SeedRoomType[];
}

export interface SeedVehicle {
  readonly key: string;
  readonly name: string;
  readonly type: VehicleType;
  readonly capacity: number;
  readonly description: string;
  readonly features: readonly string[];
  readonly isPublished: boolean;
  readonly isPricePublic: boolean;
  readonly imageCount: number;
  readonly pricePerDay: number;
}
