import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { toDateOnly } from '../common/listing/public-listing.logic.js';
import {
  canSeeCostPrice,
  COST_PRICE_FORBIDDEN_MESSAGE,
  costPriceForbidden,
} from '../common/rates/cost-price.logic.js';
import {
  checkRatePeriod,
  findRateClash,
  mergeRatePeriod,
  type RatePeriod,
} from '../common/rates/rate-periods.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateVehicleRateDto, UpdateVehicleRateDto } from './dto/vehicle-rate-input.dto.js';
import type { AdminVehicleRateDto } from './dto/vehicle-response.dto.js';
import { VEHICLE_RATE_SELECT } from './vehicle.mapper.js';
import {
  pickChanges,
  presentVehicleRate,
  RATE_NOT_FOUND_MESSAGE,
  VEHICLE_NOT_FOUND_MESSAGE,
  vehicleRateClashMessage,
} from './vehicles.logic.js';

type Tx = Prisma.TransactionClient;

const RATE_FIELDS = ['pricePerDay', 'costPrice', 'validFrom', 'validTo', 'seasonLabel'] as const;

function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(`${value}T00:00:00.000Z`);
}

function fromDate(value: Date | null): string | null {
  return value === null ? null : toDateOnly(value);
}

function checkPeriod(period: RatePeriod): void {
  const issue = checkRatePeriod(period);
  if (issue !== null)
    throw new BadRequestException({ message: 'Validation failed', errors: [issue] });
}

function refuseCostPrice(actor: SessionUser, dto: { costPrice?: unknown }): void {
  if (costPriceForbidden(actor.role, dto))
    throw new ForbiddenException(COST_PRICE_FORBIDDEN_MESSAGE);
}

/** Turns `YYYY-MM-DD` fields into the Date values Prisma stores in a `date` column. */
function toRateData(data: Record<string, unknown>): Prisma.VehicleRateUncheckedUpdateInput {
  const out: Record<string, unknown> = { ...data };
  for (const key of ['validFrom', 'validTo'] as const) {
    if (key in out) out[key] = toDate(out[key] as string | null);
  }
  return out as Prisma.VehicleRateUncheckedUpdateInput;
}

@Injectable()
export class VehicleRatesService {
  private readonly logger = new Logger(VehicleRatesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createRate(
    vehicleId: string,
    dto: CreateVehicleRateDto,
    actor: SessionUser,
  ): Promise<AdminVehicleRateDto> {
    refuseCostPrice(actor, dto);
    const period = { validFrom: dto.validFrom ?? null, validTo: dto.validTo ?? null };
    checkPeriod(period);
    const row = await this.prisma.$transaction(async (tx) => {
      await this.lockVehicle(tx, vehicleId);
      await this.refuseClash(tx, vehicleId, period);
      return tx.vehicleRate.create({
        data: {
          vehicleId,
          pricePerDay: dto.pricePerDay,
          costPrice: dto.costPrice ?? null,
          validFrom: toDate(period.validFrom),
          validTo: toDate(period.validTo),
          seasonLabel: dto.seasonLabel ?? null,
        },
        select: VEHICLE_RATE_SELECT,
      });
    });
    this.logger.log(
      `Vehicle rate created rateId=${row.id} vehicleId=${vehicleId} dated=${String(period.validFrom !== null)} costPrice=${row.costPrice === null ? 'none' : 'set'} by=${actor.id}`,
    );
    return presentVehicleRate(row, canSeeCostPrice(actor.role));
  }

  async updateRate(
    id: string,
    dto: UpdateVehicleRateDto,
    actor: SessionUser,
  ): Promise<AdminVehicleRateDto> {
    refuseCostPrice(actor, dto);
    const changes = pickChanges({ ...dto }, RATE_FIELDS);
    if (!changes.ok) throw new BadRequestException(changes.message);
    const row = await this.prisma.$transaction(async (tx) => {
      const current = await this.findActiveRate(tx, id);
      await this.lockVehicle(tx, current.vehicleId);
      const period = mergeRatePeriod(current, { validFrom: dto.validFrom, validTo: dto.validTo });
      checkPeriod(period);
      await this.refuseClash(tx, current.vehicleId, period, id);
      return tx.vehicleRate.update({
        where: { id },
        data: toRateData(changes.data),
        select: VEHICLE_RATE_SELECT,
      });
    });
    this.logger.log(
      `Vehicle rate updated rateId=${id} fields=<${changes.fields.join(',')}> by=${actor.id}`,
    );
    return presentVehicleRate(row, canSeeCostPrice(actor.role));
  }

  async archiveRate(id: string, actor: SessionUser): Promise<AdminVehicleRateDto> {
    await this.findActiveRate(this.prisma, id);
    const row = await this.prisma.vehicleRate.update({
      where: { id },
      data: { deletedAt: new Date() },
      select: VEHICLE_RATE_SELECT,
    });
    this.logger.log(`Vehicle rate archived rateId=${id} by=${actor.id}`);
    return presentVehicleRate(row, canSeeCostPrice(actor.role));
  }

  /**
   * Locks the vehicle row until the transaction ends (`FOR UPDATE`), so a
   * second rate save for the same vehicle waits here and then sees the first
   * one's rate. Without it, two parallel saves could both pass the date check.
   */
  private async lockVehicle(tx: Tx, vehicleId: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM vehicle
      WHERE id = ${vehicleId}::uuid AND deleted_at IS NULL
      FOR UPDATE`;
    if (rows.length === 0) throw new NotFoundException(VEHICLE_NOT_FOUND_MESSAGE);
  }

  private async refuseClash(
    tx: Tx,
    vehicleId: string,
    period: RatePeriod,
    selfId?: string,
  ): Promise<void> {
    const rows = await tx.vehicleRate.findMany({
      where: { vehicleId, deletedAt: null },
      select: { id: true, validFrom: true, validTo: true },
    });
    const saved = rows.map((row) => ({
      id: row.id,
      validFrom: fromDate(row.validFrom),
      validTo: fromDate(row.validTo),
    }));
    const clash = findRateClash(period, saved, selfId);
    if (clash !== null) throw new ConflictException(vehicleRateClashMessage(clash));
  }

  /** A rate of an archived vehicle counts as gone too. */
  private async findActiveRate(
    client: Tx,
    id: string,
  ): Promise<{ vehicleId: string; validFrom: string | null; validTo: string | null }> {
    const row = await client.vehicleRate.findFirst({
      where: { id, deletedAt: null, vehicle: { deletedAt: null } },
      select: { vehicleId: true, validFrom: true, validTo: true },
    });
    if (row === null) throw new NotFoundException(RATE_NOT_FOUND_MESSAGE);
    return {
      vehicleId: row.vehicleId,
      validFrom: fromDate(row.validFrom),
      validTo: fromDate(row.validTo),
    };
  }
}
