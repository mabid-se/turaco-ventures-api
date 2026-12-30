import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { defaultHeaderPhoto, prepareHeaderPhoto } from '../pdf/header-photo.js';
import { MAX_UPLOAD_BYTES } from '../uploads/uploads.logic.js';
import { chooseHeaderPhoto, type HeaderPhotoSource } from './quotation-photo.logic.js';

/** AC-10: a photo gets this long to arrive, body included. */
const PHOTO_TIMEOUT_MS = 3_000;

const IMAGES = {
  where: { deletedAt: null },
  orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  select: { url: true },
} as const satisfies Prisma.TripImageFindManyArgs;

/** The trip's photos, then its destinations' in the website's order. */
export const TRIP_PHOTOS = {
  images: IMAGES,
  destinations: {
    orderBy: [{ destination: { sortOrder: 'asc' } }, { destination: { name: 'asc' } }],
    select: { destination: { select: { images: IMAGES } } },
  },
} satisfies Prisma.TripSelect;

/** Added to the PDF's own select, so one query reads everything. */
export const PHOTO_LEAD_SELECT = {
  trip: { select: TRIP_PHOTOS },
  destination: { select: { images: IMAGES } },
} satisfies Prisma.LeadSelect;

export const PHOTO_ITEM_SELECT = {
  trip: { select: TRIP_PHOTOS },
  roomType: { select: { hotel: { select: { images: IMAGES } } } },
  vehicle: { select: { images: IMAGES } },
} satisfies Prisma.QuotationItemSelect;

export type PhotoRow = {
  lead: Prisma.LeadGetPayload<{ select: typeof PHOTO_LEAD_SELECT }>;
  items: Array<Prisma.QuotationItemGetPayload<{ select: typeof PHOTO_ITEM_SELECT }>>;
};
type TripRow = PhotoRow['lead']['trip'];

/** M9-11: a trip run without a quotation has only its trip's photos. */
export function tripPhotoRow(trip: TripRow): PhotoRow {
  return { lead: { trip, destination: null }, items: [] };
}

function urls(images: ReadonlyArray<{ url: string }> | undefined): string[] {
  return (images ?? []).map((image) => image.url);
}

function tripPhotos(trip: TripRow | undefined) {
  if (trip === null || trip === undefined) return null;
  const destinationImages = trip.destinations.flatMap((link) => urls(link.destination.images));
  return { images: urls(trip.images), destinationImages };
}

/** The photos of the first trip, hotel and vehicle line, and of what the customer asked for. */
function photoSource({ lead, items }: PhotoRow): HeaderPhotoSource {
  const rooms = items.flatMap((item) => item.roomType ?? []);
  const vehicles = items.flatMap((item) => item.vehicle ?? []);
  return {
    trip: tripPhotos(items.find((item) => item.trip !== null)?.trip),
    requestedTrip: tripPhotos(lead.trip),
    requestedDestinationImages: urls(lead.destination?.images),
    hotelImages: urls(rooms[0]?.hotel.images),
    vehicleImages: urls(vehicles[0]?.images),
  };
}

/** M9-10: loads the PDF header photo. It never fails: our own photo stands in. */
@Injectable()
export class QuotationPhotoService {
  private readonly logger = new Logger(QuotationPhotoService.name);

  constructor(private readonly config: AppConfigService) {}

  async load(row: PhotoRow): Promise<Buffer> {
    const url = chooseHeaderPhoto(photoSource(row), this.config.storage?.publicUrl);
    if (url === null) return defaultHeaderPhoto();
    try {
      return await prepareHeaderPhoto(await this.download(url));
    } catch (error) {
      const reason = error instanceof Error ? error.message.split('\n')[0] : 'unknown error';
      this.logger.warn(`PDF header photo skipped: ${reason}`);
      return defaultHeaderPhoto();
    }
  }

  /** A redirect is refused, so a file can never point the server at another address. */
  private async download(url: string): Promise<Buffer> {
    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(PHOTO_TIMEOUT_MS),
    });
    if (!response.ok || response.body === null) {
      await response.body?.cancel();
      throw new Error(`storage answered ${response.status}`);
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > MAX_UPLOAD_BYTES) throw new Error('the photo is larger than 5 MB');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
}
