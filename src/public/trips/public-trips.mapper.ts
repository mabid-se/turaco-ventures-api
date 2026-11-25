import type {
  DepartureStatus,
  DestinationRegion,
  TripCategory,
  TripInclusionKind,
  TripMeal,
  TripType,
} from '../../generated/prisma/client.js';
import type {
  PublicTripDetailDto,
  PublicTripListResponseDto,
} from './dto/public-trip-response.dto.js';
import {
  calculateSavings,
  calculateStartingPrice,
  pickCoverImageUrl,
  resolveDeparturePrice,
  selectNextDeparture,
  selectPrimaryDestination,
  toDateOnly,
} from './public-trips.logic.js';

export interface TripListRow {
  id: string;
  title: string;
  slug: string;
  categories: TripCategory[];
  type: TripType;
  durationDays: number;
  departureCities: string[];
  scheduleLabel: string | null;
  highlights: string[];
  bestSeason: string | null;
  cardNote: string | null;
  isFeatured: boolean;
  basePrice: number;
  isPricePublic: boolean;
  images: Array<{ url: string; sortOrder: number }>;
  destinations: Array<{
    destination: {
      id: string;
      name: string;
      slug: string;
      region: DestinationRegion;
      sortOrder: number;
      isPublished: boolean;
      deletedAt: Date | null;
    };
  }>;
  departures: Array<{
    startDate: Date;
    status: DepartureStatus;
    priceOverride: number | null;
  }>;
}

export interface TripDetailRow extends TripListRow {
  description: string;
  destinations: Array<{
    destination: {
      id: string;
      name: string;
      slug: string;
      region: DestinationRegion;
      summary: string;
      sortOrder: number;
      isPublished: boolean;
      deletedAt: Date | null;
    };
  }>;
  images: Array<{ id: string; url: string; sortOrder: number; caption: string | null }>;
  days: Array<{
    id: string;
    dayNumber: number;
    title: string;
    details: string;
    meals: TripMeal[];
    overnightPlace: string | null;
    travelTime: string | null;
    stops: Array<{ id: string; time: string; label: string }>;
  }>;
  inclusions: Array<{ id: string; text: string; kind: TripInclusionKind }>;
  departures: Array<{
    id: string;
    startDate: Date;
    seatsTotal: number;
    seatsTaken: number;
    status: DepartureStatus;
    priceOverride: number | null;
  }>;
}

/**
 * The first departure city, kept as `startCity` while the web still reads the
 * one-city field (M3-05). Every trip has at least one city.
 */
function mainCity(departureCities: readonly string[]): string {
  return departureCities[0] ?? '';
}

export function toTripListItem(
  trip: TripListRow,
  today: string,
): PublicTripListResponseDto['data'][number] {
  const startingPrice = calculateStartingPrice({
    isPricePublic: trip.isPricePublic,
    defaultPrice: trip.basePrice,
    departureOverrides: trip.departures.map((departure) => departure.priceOverride),
  });

  return {
    id: trip.id,
    title: trip.title,
    slug: trip.slug,
    categories: trip.categories,
    type: trip.type,
    durationDays: trip.durationDays,
    departureCities: trip.departureCities,
    startCity: mainCity(trip.departureCities),
    scheduleLabel: trip.scheduleLabel,
    highlights: trip.highlights,
    isFeatured: trip.isFeatured,
    coverImageUrl: pickCoverImageUrl(trip.images),
    defaultPrice: trip.isPricePublic ? trip.basePrice : null,
    startingPrice,
    primaryDestination: selectPrimaryDestination(trip.destinations),
    bestSeason: trip.bestSeason,
    nextDeparture: selectNextDeparture({
      isPricePublic: trip.isPricePublic,
      defaultPrice: trip.basePrice,
      today,
      departures: trip.departures,
    }),
    savings: calculateSavings({
      isPricePublic: trip.isPricePublic,
      defaultPrice: trip.basePrice,
      startingPrice,
    }),
    cardNote: trip.cardNote,
  };
}

export function toTripDetail(trip: TripDetailRow): PublicTripDetailDto {
  return {
    id: trip.id,
    title: trip.title,
    slug: trip.slug,
    description: trip.description,
    categories: trip.categories,
    type: trip.type,
    durationDays: trip.durationDays,
    departureCities: trip.departureCities,
    startCity: mainCity(trip.departureCities),
    scheduleLabel: trip.scheduleLabel,
    highlights: trip.highlights,
    bestSeason: trip.bestSeason,
    cardNote: trip.cardNote,
    isFeatured: trip.isFeatured,
    defaultPrice: trip.isPricePublic ? trip.basePrice : null,
    startingPrice: calculateStartingPrice({
      isPricePublic: trip.isPricePublic,
      defaultPrice: trip.basePrice,
      departureOverrides: trip.departures.map((departure) => departure.priceOverride),
    }),
    destinations: trip.destinations.map(({ destination }) => ({
      id: destination.id,
      name: destination.name,
      slug: destination.slug,
      region: destination.region,
      summary: destination.summary,
    })),
    images: trip.images.map((image) => ({
      id: image.id,
      url: image.url,
      sortOrder: image.sortOrder,
      caption: image.caption,
    })),
    itineraryDays: toTripItineraryDays(trip.days),
    inclusions: trip.inclusions.map((inclusion) => ({
      id: inclusion.id,
      text: inclusion.text,
      kind: inclusion.kind,
    })),
    departures: toTripDepartures(trip),
  };
}

function toTripItineraryDays(days: TripDetailRow['days']): PublicTripDetailDto['itineraryDays'] {
  return days.map((day) => ({
    id: day.id,
    dayNumber: day.dayNumber,
    title: day.title,
    details: day.details,
    meals: day.meals,
    overnightPlace: day.overnightPlace,
    travelTime: day.travelTime,
    stops: day.stops.map((stop) => ({
      id: stop.id,
      time: stop.time,
      label: stop.label,
    })),
  }));
}

function toTripDepartures(trip: TripDetailRow): PublicTripDetailDto['departures'] {
  return trip.departures.map((departure) => ({
    id: departure.id,
    startDate: toDateOnly(departure.startDate),
    seatsTotal: departure.seatsTotal,
    seatsTaken: departure.seatsTaken,
    status: departure.status,
    departurePrice: resolveDeparturePrice({
      isPricePublic: trip.isPricePublic,
      defaultPrice: trip.basePrice,
      priceOverride: departure.priceOverride,
    }),
  }));
}
