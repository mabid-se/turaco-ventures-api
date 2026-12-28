/**
 * M9-10 AC-10: which photo the PDF header uses. Pure; the caller loads it.
 */

type TripPhotos = { images: readonly string[]; destinationImages: readonly string[] };

/** Photo addresses, each list in the order the website shows them. */
export type HeaderPhotoSource = {
  /** The first trip line of the quotation. */
  trip: TripPhotos | null;
  /** The trip the customer asked for; used only without a trip line. */
  requestedTrip: TripPhotos | null;
  requestedDestinationImages: readonly string[];
  hotelImages: readonly string[];
  vehicleImages: readonly string[];
};

/** Only files in our own storage are ever loaded, never another address. */
function isInStorage(url: string, storageUrl: string): boolean {
  if (!URL.canParse(url) || !URL.canParse(storageUrl)) return false;
  // Parsing first resolves `..` and `user@host` tricks.
  return new URL(url).href.startsWith(`${new URL(storageUrl).href.replace(/\/+$/, '')}/`);
}

/** The first photo found, or `null` for our own photo. */
export function chooseHeaderPhoto(
  source: HeaderPhotoSource,
  storageUrl: string | undefined,
): string | null {
  if (storageUrl === undefined) return null;
  const trip = source.trip ?? source.requestedTrip;
  const candidates = [
    ...(trip?.images ?? []),
    ...(trip?.destinationImages ?? []),
    ...source.requestedDestinationImages,
    ...source.hotelImages,
    ...source.vehicleImages,
  ];
  return candidates.find((url) => isInStorage(url, storageUrl)) ?? null;
}
