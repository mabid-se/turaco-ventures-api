import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { validationFailed } from '../leads/lead-writes.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TRIP_NOT_FOUND_MESSAGE } from '../trips/trips.logic.js';
import type {
  CreateTripCostDto,
  PreviewTripCostDto,
  UpdateTripCostDto,
} from './dto/trip-cost-input.dto.js';
import type {
  TripCostDto,
  TripCostListDto,
  TripCostPreviewDto,
  UsedTripCostPriceDto,
} from './dto/trip-cost-response.dto.js';
import {
  basisColumns,
  COMPANY_PRICES_ARGS,
  COST_SELECT,
  toCityRows,
  toCompanyPrices,
  toLineRows,
  toPreview,
  toTripCost,
  type CostRow,
} from './trip-cost.mapper.js';
import {
  copyName,
  NO_SELLING_PRICE_MESSAGE,
  NOT_THIS_VERSION_MESSAGE,
  repeatedCityIssues,
  TRIP_COST_NOT_FOUND_MESSAGE,
} from './trip-costs.logic.js';

type Client = Prisma.TransactionClient;

/** A version is live while neither it nor its trip is archived. */
const LIVE = { deletedAt: null, trip: { deletedAt: null } } as const;

function assertCitiesOnce(cities: ReadonlyArray<{ city: string }> = []): void {
  const issues = repeatedCityIssues(cities);
  if (issues.length > 0) throw validationFailed(issues);
}

/** Cost versions of a trip (M9-01). Logs hold ids only, never an amount. */
@Injectable()
export class TripCostsService {
  private readonly logger = new Logger(TripCostsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async listForTrip(tripId: string): Promise<TripCostListDto> {
    const trip = await this.prisma.trip.findFirst({
      where: { id: tripId, deletedAt: null },
      select: {
        title: true,
        slug: true,
        durationDays: true,
        basePrice: true,
        costs: {
          where: { deletedAt: null },
          select: COST_SELECT,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        },
        companyPrices: COMPANY_PRICES_ARGS,
      },
    });
    if (trip === null) throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
    return {
      tripId,
      tripSlug: trip.slug,
      tripTitle: trip.title,
      tripDays: trip.durationDays,
      tripPrice: trip.basePrice,
      versions: trip.costs.map(toTripCost),
      companyPrices: toCompanyPrices(trip.companyPrices),
    };
  }

  async preview(dto: PreviewTripCostDto): Promise<TripCostPreviewDto> {
    assertCitiesOnce(dto.cities);
    const tripDays = await this.tripDays(dto.tripId);
    const lines = toLineRows(dto.lines).map(({ position: _position, ...line }) => line);
    const cities = toCityRows(dto.cities).map(({ position: _position, ...city }) => city);
    return toPreview({ ...basisColumns(dto), lines, cities }, tripDays);
  }

  async create(tripId: string, dto: CreateTripCostDto, actor: SessionUser): Promise<TripCostDto> {
    assertCitiesOnce(dto.cities);
    await this.tripDays(tripId);
    const row = await this.prisma.tripCost.create({
      data: {
        ...basisColumns(dto),
        tripId,
        lines: { create: toLineRows(dto.lines) },
        cities: { create: toCityRows(dto.cities) },
      },
      select: COST_SELECT,
    });
    return this.logged('created', row, actor);
  }

  async findOne(id: string): Promise<TripCostDto> {
    return toTripCost(await this.findLive(this.prisma, id));
  }

  async update(id: string, dto: UpdateTripCostDto, actor: SessionUser): Promise<TripCostDto> {
    assertCitiesOnce(dto.cities);
    const row = await this.prisma.$transaction(async (tx) => {
      await this.lockLive(tx, id);
      return tx.tripCost.update({
        where: { id },
        data: {
          ...basisColumns(dto),
          lines: dto.lines && { deleteMany: {}, create: toLineRows(dto.lines) },
          cities: dto.cities && { deleteMany: {}, create: toCityRows(dto.cities) },
        },
        select: COST_SELECT,
      });
    });
    return this.logged('changed', row, actor);
  }

  /** The copy starts without a used price: only the original changed the trip. */
  async duplicate(id: string, actor: SessionUser): Promise<TripCostDto> {
    const original = await this.findLive(this.prisma, id);
    const row = await this.prisma.tripCost.create({
      data: {
        ...basisColumns(original),
        name: copyName(original.name),
        tripId: original.tripId,
        lines: { create: original.lines.map((line, position) => ({ ...line, position })) },
        cities: { create: toCityRows(original.cities) },
      },
      select: COST_SELECT,
    });
    return this.logged('copied', row, actor);
  }

  /** AC-7: the only place where the calculator changes a trip, both rows together. */
  async usePrice(id: string, cityId: string, actor: SessionUser): Promise<UsedTripCostPriceDto> {
    const { row, tripPrice } = await this.prisma.$transaction(async (tx) => {
      await this.lockLive(tx, id);
      const version = await this.findLive(tx, id);
      const city = version.cities.find((candidate) => candidate.id === cityId);
      if (city === undefined) {
        throw validationFailed([{ field: 'cityId', message: NOT_THIS_VERSION_MESSAGE }]);
      }
      const price = city.sellingPrice;
      if (price === null) {
        throw validationFailed([{ field: 'cityId', message: NO_SELLING_PRICE_MESSAGE }]);
      }
      await tx.trip.update({ where: { id: version.tripId }, data: { basePrice: price } });
      const used = await tx.tripCost.update({
        where: { id },
        data: { usedPrice: price, usedPriceAt: new Date() },
        select: COST_SELECT,
      });
      return { row: used, tripPrice: price };
    });
    return { version: this.logged('price used', row, actor), tripPrice };
  }

  /** Soft delete: the version, its lines and its cities stay in the database. */
  async archive(id: string, actor: SessionUser): Promise<TripCostDto> {
    const row = await this.prisma.$transaction(async (tx) => {
      await this.lockLive(tx, id);
      return tx.tripCost.update({
        where: { id },
        data: { deletedAt: new Date() },
        select: COST_SELECT,
      });
    });
    return this.logged('archived', row, actor);
  }

  /** The days of a live trip, which the warnings compare with. */
  private async tripDays(tripId: string): Promise<number> {
    const trip = await this.prisma.trip.findFirst({
      where: { id: tripId, deletedAt: null },
      select: { durationDays: true },
    });
    if (trip === null) throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
    return trip.durationDays;
  }

  private async findLive(client: Client, id: string): Promise<CostRow> {
    const row = await client.tripCost.findFirst({ where: { id, ...LIVE }, select: COST_SELECT });
    if (row === null) throw new NotFoundException(TRIP_COST_NOT_FOUND_MESSAGE);
    return row;
  }

  /**
   * Holds the version and its trip until the transaction ends, so a price that
   * is being used cannot be changed or archived by another save halfway.
   */
  private async lockLive(tx: Client, id: string): Promise<void> {
    const rows = await tx.$queryRaw<unknown[]>`
      SELECT cost.id FROM trip_cost cost
      JOIN trip ON trip.id = cost.trip_id
      WHERE cost.id = ${id}::uuid AND cost.deleted_at IS NULL AND trip.deleted_at IS NULL
      FOR UPDATE`;
    if (rows.length === 0) throw new NotFoundException(TRIP_COST_NOT_FOUND_MESSAGE);
  }

  private logged(action: string, row: CostRow, actor: SessionUser): TripCostDto {
    this.logger.log(`Trip cost ${action} costId=${row.id} tripId=${row.tripId} by=${actor.id}`);
    return toTripCost(row);
  }
}
