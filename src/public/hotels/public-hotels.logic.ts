/**
 * Pure mapping for the public hotel card. The same card is used by the hotel
 * list and by the hotels section of a destination page, so the fields and the
 * price rule stay in one place. No Nest, no Prisma and no I/O.
 */

import {
  pickCoverImageUrl,
  pickStartingPrice,
  toDateOnly,
} from '../../common/listing/public-listing.logic.js';

export interface HotelRateLike {
  pricePerNight: number;
  validFrom: Date | null;
  validTo: Date | null;
}

export interface HotelImageLike {
  id: string;
  url: string;
  sortOrder: number;
  caption: string | null;
}

export interface HotelRoomTypeLike {
  id: string;
  name: string;
  capacity: number;
  rates: readonly HotelRateLike[];
}

export interface HotelCardDestination {
  id: string;
  name: string;
  slug: string;
}

export interface HotelCardSource {
  id: string;
  name: string;
  address: string;
  starRating: number | null;
  amenities: readonly string[];
  isPricePublic: boolean;
  destination: HotelCardDestination;
  images: readonly HotelImageLike[];
  roomTypes: readonly HotelRoomTypeLike[];
}

export interface PublicHotelImage {
  id: string;
  url: string;
  sortOrder: number;
  caption: string | null;
}

export interface PublicHotelRoomType {
  id: string;
  name: string;
  capacity: number;
}

export interface PublicHotelCard {
  id: string;
  name: string;
  destination: HotelCardDestination;
  address: string;
  starRating: number | null;
  amenities: string[];
  coverImageUrl: string | null;
  startingPrice: number | null;
  images: PublicHotelImage[];
  roomTypes: PublicHotelRoomType[];
}

/** Images are ordered for the gallery; room types by name for a stable card. */
export function toPublicHotelCard(hotel: HotelCardSource, today: string): PublicHotelCard {
  const images = [...hotel.images]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((image) => ({
      id: image.id,
      url: image.url,
      sortOrder: image.sortOrder,
      caption: image.caption,
    }));

  const roomTypes = [...hotel.roomTypes]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((roomType) => ({
      id: roomType.id,
      name: roomType.name,
      capacity: roomType.capacity,
    }));

  const rates = hotel.roomTypes.flatMap((roomType) =>
    roomType.rates.map((rate) => ({
      price: rate.pricePerNight,
      validFrom: rate.validFrom === null ? null : toDateOnly(rate.validFrom),
      validTo: rate.validTo === null ? null : toDateOnly(rate.validTo),
    })),
  );

  return {
    id: hotel.id,
    name: hotel.name,
    destination: hotel.destination,
    address: hotel.address,
    starRating: hotel.starRating,
    amenities: [...hotel.amenities],
    coverImageUrl: pickCoverImageUrl(images),
    startingPrice: pickStartingPrice({
      isPricePublic: hotel.isPricePublic,
      today,
      rates,
    }),
    images,
    roomTypes,
  };
}
