import { pickFreeSlug, slugOrWord } from '../../common/slug/slug.logic.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { seedId } from './seed-id.js';
import type { RateWindow } from './starter-content.logic.js';
import { buildPlaceholderImages } from './starter-content.logic.js';
import type { SeedVehicle } from './starter-content.types.js';
import { VEHICLE_SEEDS } from './vehicles.data.js';
import { markdownToHtml } from '../../common/rich-text/rich-text.logic.js';

export interface VehicleSeedResult {
  readonly rows: number;
  readonly images: number;
  readonly rates: number;
}

function vehicleData(seed: SeedVehicle) {
  return {
    name: seed.name,
    type: seed.type,
    capacity: seed.capacity,
    description: markdownToHtml(seed.description),
    features: [...seed.features],
    isPublished: seed.isPublished,
    isPricePublic: seed.isPricePublic,
    deletedAt: null,
  };
}

function pushImages(
  rows: Prisma.VehicleImageCreateManyInput[],
  vehicleId: string,
  seed: SeedVehicle,
): void {
  for (const image of buildPlaceholderImages(`vehicle-${seed.key}`, seed.imageCount, seed.name)) {
    rows.push({
      id: seedId('vehicle-image', image.key),
      vehicleId,
      url: image.url,
      sortOrder: image.sortOrder,
      caption: image.caption,
    });
  }
}

function pushRate(
  rows: Prisma.VehicleRateCreateManyInput[],
  seed: SeedVehicle,
  window: RateWindow,
): void {
  rows.push({
    id: seedId('vehicle-rate', seed.key),
    vehicleId: seedId('vehicle', seed.key),
    pricePerDay: seed.pricePerDay,
    validFrom: new Date(`${window.validFrom}T00:00:00.000Z`),
    validTo: new Date(`${window.validTo}T00:00:00.000Z`),
    seasonLabel: 'Standard',
  });
}

export async function seedVehicles(
  client: PrismaClient,
  window: RateWindow,
): Promise<VehicleSeedResult> {
  // Rows from an earlier run are skipped by id and keep their slug (M9-02).
  const saved = await client.vehicle.findMany({ select: { slug: true } });
  const takenSlugs = saved.map((row) => row.slug);
  const vehicleRows: Prisma.VehicleCreateManyInput[] = [];

  for (const seed of VEHICLE_SEEDS) {
    const slug = pickFreeSlug(slugOrWord(seed.name, 'vehicle'), takenSlugs);
    takenSlugs.push(slug);
    vehicleRows.push({ id: seedId('vehicle', seed.key), slug, ...vehicleData(seed) });
  }

  await client.vehicle.createMany({ data: vehicleRows, skipDuplicates: true });

  const imageRows: Prisma.VehicleImageCreateManyInput[] = [];
  const rateRows: Prisma.VehicleRateCreateManyInput[] = [];

  for (const seed of VEHICLE_SEEDS) {
    pushImages(imageRows, seedId('vehicle', seed.key), seed);
    pushRate(rateRows, seed, window);
  }

  await Promise.all([
    client.vehicleImage.createMany({ data: imageRows, skipDuplicates: true }),
    client.vehicleRate.createMany({ data: rateRows, skipDuplicates: true }),
  ]);

  return {
    rows: vehicleRows.length,
    images: imageRows.length,
    rates: rateRows.length,
  };
}
