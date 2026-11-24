import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { cleanImageList, type CleanImageRow } from '../common/images/image-list.logic.js';
import {
  planOrderedListReplace,
  type OrderedListPlan,
} from '../common/images/ordered-list.logic.js';
import { canSeeCostPrice } from '../common/rates/cost-price.logic.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminHotelRoomTypeDto, HotelImageListResponseDto } from './dto/hotel-response.dto.js';
import type { ReplaceHotelImagesDto } from './dto/replace-hotel-images.dto.js';
import type { CreateHotelRoomTypeDto, UpdateHotelRoomTypeDto } from './dto/room-type-input.dto.js';
import { ROOM_TYPE_SELECT, toHotelImage, toRoomType } from './hotel.mapper.js';
import {
  HOTEL_NOT_FOUND_MESSAGE,
  NOT_THIS_HOTEL_MESSAGE,
  pickChanges,
  ROOM_TYPE_NOT_FOUND_MESSAGE,
  roomTypeNameConflictMessage,
} from './hotels.logic.js';

type Issue = { field: string; message: string };
type Tx = Prisma.TransactionClient;

function validationError(issues: Issue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: issues });
}

/** The shared planner says "destination"; this list belongs to a hotel. */
function forHotel(issues: Issue[]): Issue[] {
  return issues.map((issue) =>
    issue.field.endsWith('.id') ? { ...issue, message: NOT_THIS_HOTEL_MESSAGE } : issue,
  );
}

function isUniqueClash(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

@Injectable()
export class HotelContentService {
  private readonly logger = new Logger(HotelContentService.name);

  constructor(private readonly prisma: PrismaService) {}

  async replaceImages(
    hotelId: string,
    dto: ReplaceHotelImagesDto,
    actor: SessionUser,
  ): Promise<HotelImageListResponseDto> {
    const built = cleanImageList(dto.images);
    if (!built.ok) throw validationError(built.issues);
    const result = await this.prisma.$transaction(async (tx) => {
      await this.ensureActiveHotel(tx, hotelId);
      const saved = await tx.hotelImage.findMany({
        where: { hotelId, deletedAt: null },
        select: { id: true },
      });
      const planned = planOrderedListReplace(
        saved.map((row) => row.id),
        built.data,
        'images',
      );
      if (!planned.ok) throw validationError(forHotel(planned.issues));
      await this.applyImagePlan(tx, hotelId, planned.plan);
      await tx.hotel.update({ where: { id: hotelId }, data: { updatedAt: new Date() } });
      const rows = await tx.hotelImage.findMany({
        where: { hotelId, deletedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      });
      return { rows, counts: planned.plan.counts };
    });
    const { updated, added, archived } = result.counts;
    this.logger.log(
      `Hotel images replaced hotelId=${hotelId} updated=${String(updated)} added=${String(added)} archived=${String(archived)} by=${actor.id}`,
    );
    return { data: result.rows.map(toHotelImage) };
  }

  async createRoomType(
    hotelId: string,
    dto: CreateHotelRoomTypeDto,
    actor: SessionUser,
  ): Promise<AdminHotelRoomTypeDto> {
    await this.ensureActiveHotel(this.prisma, hotelId);
    await this.ensureFreeName(hotelId, dto.name);
    const row = await this.saveName(dto.name, () =>
      this.prisma.hotelRoomType.create({
        data: { hotelId, name: dto.name, capacity: dto.capacity },
        select: ROOM_TYPE_SELECT,
      }),
    );
    this.logger.log(
      `Hotel room type created roomTypeId=${row.id} hotelId=${hotelId} by=${actor.id}`,
    );
    return toRoomType(row, canSeeCostPrice(actor.role));
  }

  async updateRoomType(
    id: string,
    dto: UpdateHotelRoomTypeDto,
    actor: SessionUser,
  ): Promise<AdminHotelRoomTypeDto> {
    const changes = pickChanges({ ...dto }, ['name', 'capacity']);
    if (!changes.ok) throw new BadRequestException(changes.message);
    const current = await this.findActiveRoomType(this.prisma, id);
    if (dto.name !== undefined) await this.ensureFreeName(current.hotelId, dto.name, id);
    const row = await this.saveName(dto.name ?? '', () =>
      this.prisma.hotelRoomType.update({
        where: { id },
        data: changes.data,
        select: ROOM_TYPE_SELECT,
      }),
    );
    this.logger.log(
      `Hotel room type updated roomTypeId=${id} fields=<${changes.fields.join(',')}> by=${actor.id}`,
    );
    return toRoomType(row, canSeeCostPrice(actor.role));
  }

  /** Archives the room type and its active rates together. */
  async archiveRoomType(id: string, actor: SessionUser): Promise<AdminHotelRoomTypeDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      await this.findActiveRoomType(tx, id);
      const now = new Date();
      const rates = await tx.hotelRate.updateMany({
        where: { roomTypeId: id, deletedAt: null },
        data: { deletedAt: now },
      });
      const row = await tx.hotelRoomType.update({
        where: { id },
        data: { deletedAt: now },
        select: ROOM_TYPE_SELECT,
      });
      return { row, rates: rates.count };
    });
    this.logger.log(
      `Hotel room type archived roomTypeId=${id} rates=${String(result.rates)} by=${actor.id}`,
    );
    return toRoomType(result.row, canSeeCostPrice(actor.role));
  }

  private async ensureActiveHotel(client: Tx, hotelId: string): Promise<void> {
    const found = await client.hotel.count({ where: { id: hotelId, deletedAt: null } });
    if (found === 0) throw new NotFoundException(HOTEL_NOT_FOUND_MESSAGE);
  }

  private async findActiveRoomType(client: Tx, id: string): Promise<{ hotelId: string }> {
    const row = await client.hotelRoomType.findFirst({
      where: { id, deletedAt: null, hotel: { deletedAt: null } },
      select: { hotelId: true },
    });
    if (row === null) throw new NotFoundException(ROOM_TYPE_NOT_FOUND_MESSAGE);
    return row;
  }

  /** Names are unique per hotel in any case, archived room types included (decision Q3). */
  private async ensureFreeName(hotelId: string, name: string, selfId?: string): Promise<void> {
    const taken = await this.prisma.hotelRoomType.count({
      where: {
        hotelId,
        name: { equals: name, mode: 'insensitive' },
        ...(selfId === undefined ? {} : { id: { not: selfId } }),
      },
    });
    if (taken > 0) throw new ConflictException(roomTypeNameConflictMessage(name));
  }

  /** The unique index catches two saves of the same name at the same moment. */
  private async saveName<T>(name: string, save: () => Promise<T>): Promise<T> {
    try {
      return await save();
    } catch (error) {
      if (isUniqueClash(error)) throw new ConflictException(roomTypeNameConflictMessage(name));
      throw error;
    }
  }

  private async applyImagePlan(
    tx: Tx,
    hotelId: string,
    plan: OrderedListPlan<CleanImageRow>,
  ): Promise<void> {
    for (const update of plan.updates) {
      await tx.hotelImage.update({
        where: { id: update.id, hotelId, deletedAt: null },
        data: { url: update.row.url, caption: update.row.caption, sortOrder: update.sortOrder },
      });
    }
    if (plan.adds.length > 0) {
      await tx.hotelImage.createMany({
        data: plan.adds.map((add) => ({
          hotelId,
          url: add.row.url,
          caption: add.row.caption,
          sortOrder: add.sortOrder,
        })),
      });
    }
    if (plan.archiveIds.length > 0) {
      await tx.hotelImage.updateMany({
        where: { id: { in: plan.archiveIds }, hotelId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
  }
}
