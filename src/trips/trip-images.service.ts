import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { cleanImageList, type CleanImageRow } from '../common/images/image-list.logic.js';
import {
  planOrderedListReplace,
  type OrderedListPlan,
} from '../common/images/ordered-list.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ReplaceTripImagesDto } from './dto/replace-trip-images.dto.js';
import type { TripImageListResponseDto } from './dto/trip-response.dto.js';
import { toTripImage } from './trip.mapper.js';
import { NOT_THIS_TRIP_MESSAGE, TRIP_NOT_FOUND_MESSAGE, type FieldIssue } from './trips.logic.js';

type Tx = Prisma.TransactionClient;

function validationError(issues: FieldIssue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: issues });
}

/** The shared planner says "destination"; this list belongs to a trip. */
function forTrip(issues: FieldIssue[]): FieldIssue[] {
  return issues.map((issue) =>
    issue.field.endsWith('.id') ? { ...issue, message: NOT_THIS_TRIP_MESSAGE } : issue,
  );
}

@Injectable()
export class TripImagesService {
  private readonly logger = new Logger(TripImagesService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Replaces the ordered list in one transaction: a bad row changes nothing (M3-02 rule). */
  async replaceImages(
    tripId: string,
    dto: ReplaceTripImagesDto,
    actor: SessionUser,
  ): Promise<TripImageListResponseDto> {
    const built = cleanImageList(dto.images);
    if (!built.ok) throw validationError(built.issues);
    const result = await this.prisma.$transaction(async (tx) => {
      const found = await tx.trip.count({ where: { id: tripId, deletedAt: null } });
      if (found === 0) throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
      const saved = await tx.tripImage.findMany({
        where: { tripId, deletedAt: null },
        select: { id: true },
      });
      const planned = planOrderedListReplace(
        saved.map((row) => row.id),
        built.data,
        'images',
      );
      if (!planned.ok) throw validationError(forTrip(planned.issues));
      await this.applyPlan(tx, tripId, planned.plan);
      await tx.trip.update({ where: { id: tripId }, data: { updatedAt: new Date() } });
      const rows = await tx.tripImage.findMany({
        where: { tripId, deletedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      });
      return { rows, counts: planned.plan.counts };
    });
    const { updated, added, archived } = result.counts;
    this.logger.log(
      `Trip images replaced tripId=${tripId} updated=${String(updated)} added=${String(added)} archived=${String(archived)} by=${actor.id}`,
    );
    return { data: result.rows.map(toTripImage) };
  }

  private async applyPlan(
    tx: Tx,
    tripId: string,
    plan: OrderedListPlan<CleanImageRow>,
  ): Promise<void> {
    for (const update of plan.updates) {
      await tx.tripImage.update({
        where: { id: update.id, tripId, deletedAt: null },
        data: { url: update.row.url, caption: update.row.caption, sortOrder: update.sortOrder },
      });
    }
    if (plan.adds.length > 0) {
      await tx.tripImage.createMany({
        data: plan.adds.map((add) => ({
          tripId,
          url: add.row.url,
          caption: add.row.caption,
          sortOrder: add.sortOrder,
        })),
      });
    }
    if (plan.archiveIds.length > 0) {
      await tx.tripImage.updateMany({
        where: { id: { in: plan.archiveIds }, tripId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
  }
}
