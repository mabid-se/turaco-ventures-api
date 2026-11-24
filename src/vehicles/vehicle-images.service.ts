import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { cleanImageList, type CleanImageRow } from '../common/images/image-list.logic.js';
import {
  planOrderedListReplace,
  type OrderedListPlan,
} from '../common/images/ordered-list.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ReplaceVehicleImagesDto } from './dto/replace-vehicle-images.dto.js';
import type { VehicleImageListResponseDto } from './dto/vehicle-response.dto.js';
import { toVehicleImage } from './vehicle.mapper.js';
import { NOT_THIS_VEHICLE_MESSAGE, VEHICLE_NOT_FOUND_MESSAGE } from './vehicles.logic.js';

type Issue = { field: string; message: string };
type Tx = Prisma.TransactionClient;

function validationError(issues: Issue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: issues });
}

/** The shared planner says "destination"; this list belongs to a vehicle. */
function forVehicle(issues: Issue[]): Issue[] {
  return issues.map((issue) =>
    issue.field.endsWith('.id') ? { ...issue, message: NOT_THIS_VEHICLE_MESSAGE } : issue,
  );
}

@Injectable()
export class VehicleImagesService {
  private readonly logger = new Logger(VehicleImagesService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Replaces the ordered list in one transaction: a bad row changes nothing (M3-02 rule). */
  async replaceImages(
    vehicleId: string,
    dto: ReplaceVehicleImagesDto,
    actor: SessionUser,
  ): Promise<VehicleImageListResponseDto> {
    const built = cleanImageList(dto.images);
    if (!built.ok) throw validationError(built.issues);
    const result = await this.prisma.$transaction(async (tx) => {
      const found = await tx.vehicle.count({ where: { id: vehicleId, deletedAt: null } });
      if (found === 0) throw new NotFoundException(VEHICLE_NOT_FOUND_MESSAGE);
      const saved = await tx.vehicleImage.findMany({
        where: { vehicleId, deletedAt: null },
        select: { id: true },
      });
      const planned = planOrderedListReplace(
        saved.map((row) => row.id),
        built.data,
        'images',
      );
      if (!planned.ok) throw validationError(forVehicle(planned.issues));
      await this.applyPlan(tx, vehicleId, planned.plan);
      await tx.vehicle.update({ where: { id: vehicleId }, data: { updatedAt: new Date() } });
      const rows = await tx.vehicleImage.findMany({
        where: { vehicleId, deletedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      });
      return { rows, counts: planned.plan.counts };
    });
    const { updated, added, archived } = result.counts;
    this.logger.log(
      `Vehicle images replaced vehicleId=${vehicleId} updated=${String(updated)} added=${String(added)} archived=${String(archived)} by=${actor.id}`,
    );
    return { data: result.rows.map(toVehicleImage) };
  }

  private async applyPlan(
    tx: Tx,
    vehicleId: string,
    plan: OrderedListPlan<CleanImageRow>,
  ): Promise<void> {
    for (const update of plan.updates) {
      await tx.vehicleImage.update({
        where: { id: update.id, vehicleId, deletedAt: null },
        data: { url: update.row.url, caption: update.row.caption, sortOrder: update.sortOrder },
      });
    }
    if (plan.adds.length > 0) {
      await tx.vehicleImage.createMany({
        data: plan.adds.map((add) => ({
          vehicleId,
          url: add.row.url,
          caption: add.row.caption,
          sortOrder: add.sortOrder,
        })),
      });
    }
    if (plan.archiveIds.length > 0) {
      await tx.vehicleImage.updateMany({
        where: { id: { in: plan.archiveIds }, vehicleId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
  }
}
