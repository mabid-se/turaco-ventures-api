import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { deriveBestSeason } from '../../public/destinations/public-destinations.logic.js';
import { DESTINATION_SEEDS } from './destinations.data.js';
import { seedId } from './seed-id.js';
import {
  buildPlaceholderImageUrl,
  buildPlaceholderImages,
  buildSeasonMonths,
  isValidStarterImageCount,
} from './starter-content.logic.js';
import type { SeedDestination } from './starter-content.types.js';
import { markdownToHtml } from '../../common/rich-text/rich-text.logic.js';

export interface DestinationSeedResult {
  readonly ids: Map<string, string>;
  readonly rows: number;
  readonly images: number;
  readonly attractions: number;
}

function destinationData(seed: SeedDestination) {
  const seasonMonths = buildSeasonMonths(seed.bestMonths);

  return {
    name: seed.name,
    slug: seed.slug,
    region: seed.region,
    summary: seed.summary,
    description: markdownToHtml(seed.description),
    seasonMonths,
    bestSeason: deriveBestSeason(seasonMonths),
    travelTips: [...seed.travelTips],
    latitude: seed.latitude,
    longitude: seed.longitude,
    isFeatured: seed.isFeatured,
    isPublished: seed.isPublished,
    sortOrder: seed.sortOrder,
    deletedAt: null,
  };
}

function pushImages(
  rows: Prisma.DestinationImageCreateManyInput[],
  destinationId: string,
  seed: SeedDestination,
): void {
  for (const image of buildPlaceholderImages(
    `destination-${seed.key}`,
    seed.imageCount,
    seed.name,
  )) {
    rows.push({
      id: seedId('destination-image', image.key),
      destinationId,
      url: image.url,
      sortOrder: image.sortOrder,
      caption: image.caption,
    });
  }
}

function pushAttractions(
  rows: Prisma.AttractionCreateManyInput[],
  destinationId: string,
  seed: SeedDestination,
): void {
  for (const [position, attraction] of seed.attractions.entries()) {
    rows.push({
      id: seedId('attraction', `${seed.key}:${attraction.key}`),
      destinationId,
      name: attraction.name,
      description: attraction.description,
      imageUrl: buildPlaceholderImageUrl(`attraction-${seed.key}-${attraction.key}`),
      sortOrder: position + 1,
    });
  }
}

export async function seedDestinations(client: PrismaClient): Promise<DestinationSeedResult> {
  const ids = new Map<string, string>();
  const destinationRows: Prisma.DestinationCreateManyInput[] = [];

  for (const seed of DESTINATION_SEEDS) {
    if (!isValidStarterImageCount(seed.imageCount)) {
      throw new Error(`Destination ${seed.key} needs 3-6 images`);
    }

    const id = seedId('destination', seed.key);
    ids.set(seed.key, id);
    destinationRows.push({ id, ...destinationData(seed) });
  }

  await client.destination.createMany({ data: destinationRows, skipDuplicates: true });

  const imageRows: Prisma.DestinationImageCreateManyInput[] = [];
  const attractionRows: Prisma.AttractionCreateManyInput[] = [];

  for (const seed of DESTINATION_SEEDS) {
    const destinationId = ids.get(seed.key);
    if (destinationId === undefined) {
      throw new Error(`Destination ${seed.key} was not seeded`);
    }
    pushImages(imageRows, destinationId, seed);
    pushAttractions(attractionRows, destinationId, seed);
  }

  await client.destinationImage.createMany({ data: imageRows, skipDuplicates: true });
  await client.attraction.createMany({ data: attractionRows, skipDuplicates: true });

  return {
    ids,
    rows: destinationRows.length,
    images: imageRows.length,
    attractions: attractionRows.length,
  };
}
