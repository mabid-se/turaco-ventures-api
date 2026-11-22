import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import {
  checkRatePeriod,
  findRateClash,
  mergeRatePeriod,
  type RatePeriod,
} from '../common/rates/rate-periods.logic.js';
import { toDateOnly } from '../common/listing/public-listing.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateHotelRateDto, UpdateHotelRateDto } from './dto/hotel-rate-input.dto.js';
import type { AdminHotelRateDto } from './dto/hotel-response.dto.js';
import { RATE_SELECT } from './hotel.mapper.js';
import {
  canSeeCostPrice,
  COST_PRICE_FORBIDDEN_MESSAGE,
  costPriceForbidden,
  pickChanges,
  presentRate,
  RATE_NOT_FOUND_MESSAGE,
  rateClashMessage,
  ROOM_TYPE_NOT_FOUND_MESSAGE,
} from './hotels.logic.js';

type Tx = Prisma.TransactionClient;

const RATE_FIELDS = ['pricePerNight', 'costPrice', 'validFrom', 'validTo', 'seasonLabel'] as const;

/** The remote test and dev databases are slow; give the locked save some room. */
const RATE_TRANSACTION = { maxWait: 10_000, timeout: 20_000 };

function toDate(value: string | null): Date | null {
  return value === null ? null : new Date(`${value}T00:00:00.000Z`);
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
function toRateData(data: Record<string, unknown>): Prisma.HotelRateUncheckedUpdateInput {
  const out: Record<string, unknown> = { ...data };
  for (const key of ['validFrom', 'validTo'] as const) {
    if (key in out) out[key] = toDate(out[key] as string | null);
  }
  return out as Prisma.HotelRateUncheckedUpdateInput;
}

@Injectable()
export class HotelRatesService {
  private readonly logger = new Logger(HotelRatesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createRate(
    roomTypeId: string,
    dto: CreateHotelRateDto,
    actor: SessionUser,
  ): Promise<AdminHotelRateDto> {
    refuseCostPrice(actor, dto);
    const period = { validFrom: dto.validFrom ?? null, validTo: dto.validTo ?? null };
    checkPeriod(period);
    const row = await this.prisma.$transaction(async (tx) => {
      await this.lockRoomType(tx, roomTypeId);
      await this.refuseClash(tx, roomTypeId, period);
      return tx.hotelRate.create({
        data: {
          roomTypeId,
          pricePerNight: dto.pricePerNight,
          costPrice: dto.costPrice ?? null,
          validFrom: toDate(period.validFrom),
          validTo: toDate(period.validTo),
          seasonLabel: dto.seasonLabel ?? null,
        },
        select: RATE_SELECT,
      });
    }, RATE_TRANSACTION);
    this.logger.log(
      `Hotel rate created rateId=${row.id} roomTypeId=${roomTypeId} dated=${String(period.validFrom !== null)} costPrice=${row.costPrice === null ? 'none' : 'set'} by=${actor.id}`,
    );
    return presentRate(row, canSeeCostPrice(actor.role));
  }

  async updateRate(
    id: string,
    dto: UpdateHotelRateDto,
    actor: SessionUser,
  ): Promise<AdminHotelRateDto> {
    refuseCostPrice(actor, dto);
    const changes = pickChanges({ ...dto }, RATE_FIELDS);
    if (!changes.ok) throw new BadRequestException(changes.message);
    const row = await this.prisma.$transaction(async (tx) => {
      const current = await this.findActiveRate(tx, id);
      await this.lockRoomType(tx, current.roomTypeId);
      const saved = { validFrom: current.validFrom, validTo: current.validTo };
      const period = mergeRatePeriod(saved, { validFrom: dto.validFrom, validTo: dto.validTo });
      checkPeriod(period);
      await this.refuseClash(tx, current.roomTypeId, period, id);
      return tx.hotelRate.update({
        where: { id },
        data: toRateData(changes.data),
        select: RATE_SELECT,
      });
    }, RATE_TRANSACTION);
    this.logger.log(
      `Hotel rate updated rateId=${id} fields=<${changes.fields.join(',')}> by=${actor.id}`,
    );
    return presentRate(row, canSeeCostPrice(actor.role));
  }

  async archiveRate(id: string, actor: SessionUser): Promise<AdminHotelRateDto> {
    await this.findActiveRate(this.prisma, id);
    const row = await this.prisma.hotelRate.update({
      where: { id },
      data: { deletedAt: new Date() },
      select: RATE_SELECT,
    });
    this.logger.log(`Hotel rate archived rateId=${id} by=${actor.id}`);
    return presentRate(row, canSeeCostPrice(actor.role));
  }

  /**
   * Locks the room type row until the transaction ends (`FOR UPDATE`), so a
   * second save for the same room type waits here and then sees the first
   * one's rate. Without it, two parallel saves could both pass the date check.
   */
  private async lockRoomType(tx: Tx, roomTypeId: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT rt.id FROM hotel_room_type rt
      JOIN hotel h ON h.id = rt.hotel_id
      WHERE rt.id = ${roomTypeId}::uuid AND rt.deleted_at IS NULL AND h.deleted_at IS NULL
      FOR UPDATE OF rt`;
    if (rows.length === 0) throw new NotFoundException(ROOM_TYPE_NOT_FOUND_MESSAGE);
  }

  private async refuseClash(
    tx: Tx,
    roomTypeId: string,
    period: RatePeriod,
    selfId?: string,
  ): Promise<void> {
    const rows = await tx.hotelRate.findMany({
      where: { roomTypeId, deletedAt: null },
      select: { id: true, validFrom: true, validTo: true },
    });
    const saved = rows.map((row) => ({
      id: row.id,
      validFrom: row.validFrom === null ? null : toDateOnly(row.validFrom),
      validTo: row.validTo === null ? null : toDateOnly(row.validTo),
    }));
    const clash = findRateClash(period, saved, selfId);
    if (clash !== null) throw new ConflictException(rateClashMessage(clash));
  }

  private async findActiveRate(
    client: Tx,
    id: string,
  ): Promise<{ roomTypeId: string; validFrom: string | null; validTo: string | null }> {
    const row = await client.hotelRate.findFirst({
      where: { id, deletedAt: null, roomType: { deletedAt: null, hotel: { deletedAt: null } } },
      select: { roomTypeId: true, validFrom: true, validTo: true },
    });
    if (row === null) throw new NotFoundException(RATE_NOT_FOUND_MESSAGE);
    return {
      roomTypeId: row.roomTypeId,
      validFrom: row.validFrom === null ? null : toDateOnly(row.validFrom),
      validTo: row.validTo === null ? null : toDateOnly(row.validTo),
    };
  }
}
