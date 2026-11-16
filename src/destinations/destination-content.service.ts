import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { cleanImageList, type CleanImageRow } from '../common/images/image-list.logic.js';
import {
  planOrderedListReplace,
  type OrderedListPlan,
} from '../common/images/ordered-list.logic.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  cleanAttractionInputs,
  type AttractionWriteInput,
  type CleanAttraction,
} from './attractions.logic.js';
import type { DestinationFieldIssue } from './destination.types.js';
import { DESTINATION_NOT_FOUND_MESSAGE } from './destinations.logic.js';
import type {
  AdminAttractionDto,
  AdminDestinationImageDto,
  AttractionListResponseDto,
  DestinationImageListResponseDto,
} from './dto/destination-response.dto.js';
import type { ReplaceDestinationAttractionsDto } from './dto/replace-destination-attractions.dto.js';
import type { ReplaceDestinationImagesDto } from './dto/replace-destination-images.dto.js';

type ContentPlan<T extends { id?: string }> = OrderedListPlan<T>;

function validationError(issues: DestinationFieldIssue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: issues });
}

const IMAGE_ORDER = [{ sortOrder: 'asc' }, { id: 'asc' }] as const;
const ATTRACTION_ORDER = [{ sortOrder: 'asc' }, { id: 'asc' }] as const;

@Injectable()
export class DestinationContentService {
  private readonly logger = new Logger(DestinationContentService.name);

  constructor(private readonly prisma: PrismaService) {}

  async replaceAttractions(
    destinationId: string,
    dto: ReplaceDestinationAttractionsDto,
    actor: SessionUser,
  ): Promise<AttractionListResponseDto> {
    const built = cleanAttractionInputs(dto.attractions as AttractionWriteInput[]);
    if (!built.ok) throw validationError(built.issues);
    const result = await this.prisma.$transaction(async (tx) => {
      await this.ensureActiveDestination(tx, destinationId);
      const savedIds = await this.activeAttractionIds(tx, destinationId);
      const planned = planOrderedListReplace(savedIds, built.data, 'attractions');
      if (!planned.ok) throw validationError(planned.issues);
      await this.applyAttractionPlan(tx, destinationId, planned.plan);
      await this.touchDestination(tx, destinationId);
      const rows = await tx.attraction.findMany({
        where: { destinationId, deletedAt: null },
        orderBy: [...ATTRACTION_ORDER],
      });
      return { rows, counts: planned.plan.counts };
    });
    this.logger.log(
      `Destination attractions replaced destinationId=${destinationId} updated=${String(result.counts.updated)} added=${String(result.counts.added)} archived=${String(result.counts.archived)} by=${actor.id}`,
    );
    return { data: result.rows.map(this.toAttraction) };
  }

  async replaceImages(
    destinationId: string,
    dto: ReplaceDestinationImagesDto,
    actor: SessionUser,
  ): Promise<DestinationImageListResponseDto> {
    const built = cleanImageList(dto.images);
    if (!built.ok) throw validationError(built.issues);
    const result = await this.prisma.$transaction(async (tx) => {
      await this.ensureActiveDestination(tx, destinationId);
      const savedIds = await this.activeImageIds(tx, destinationId);
      const planned = planOrderedListReplace(savedIds, built.data, 'images');
      if (!planned.ok) throw validationError(planned.issues);
      await this.applyImagePlan(tx, destinationId, planned.plan);
      await this.touchDestination(tx, destinationId);
      const rows = await tx.destinationImage.findMany({
        where: { destinationId, deletedAt: null },
        orderBy: [...IMAGE_ORDER],
      });
      return { rows, counts: planned.plan.counts };
    });
    this.logger.log(
      `Destination images replaced destinationId=${destinationId} updated=${String(result.counts.updated)} added=${String(result.counts.added)} archived=${String(result.counts.archived)} by=${actor.id}`,
    );
    return { data: result.rows.map(this.toImage) };
  }

  private async ensureActiveDestination(
    tx: Prisma.TransactionClient,
    destinationId: string,
  ): Promise<void> {
    const row = await tx.destination.findFirst({
      where: { id: destinationId, deletedAt: null },
      select: { id: true },
    });
    if (row === null) throw new NotFoundException(DESTINATION_NOT_FOUND_MESSAGE);
  }

  private async activeAttractionIds(
    tx: Prisma.TransactionClient,
    destinationId: string,
  ): Promise<string[]> {
    const rows = await tx.attraction.findMany({
      where: { destinationId, deletedAt: null },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  private async activeImageIds(
    tx: Prisma.TransactionClient,
    destinationId: string,
  ): Promise<string[]> {
    const rows = await tx.destinationImage.findMany({
      where: { destinationId, deletedAt: null },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  private async applyAttractionPlan(
    tx: Prisma.TransactionClient,
    destinationId: string,
    plan: ContentPlan<CleanAttraction>,
  ): Promise<void> {
    for (const update of plan.updates) {
      await tx.attraction.update({
        where: { id: update.id, destinationId, deletedAt: null },
        data: { ...this.attractionData(update.row), sortOrder: update.sortOrder },
      });
    }
    if (plan.adds.length > 0) {
      await tx.attraction.createMany({
        data: plan.adds.map((add) => ({
          ...this.attractionData(add.row),
          destinationId,
          sortOrder: add.sortOrder,
        })),
      });
    }
    if (plan.archiveIds.length > 0) {
      await tx.attraction.updateMany({
        where: { id: { in: plan.archiveIds }, destinationId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
  }

  private async applyImagePlan(
    tx: Prisma.TransactionClient,
    destinationId: string,
    plan: ContentPlan<CleanImageRow>,
  ): Promise<void> {
    for (const update of plan.updates) {
      await tx.destinationImage.update({
        where: { id: update.id, destinationId, deletedAt: null },
        data: {
          url: update.row.url,
          caption: update.row.caption,
          sortOrder: update.sortOrder,
        },
      });
    }
    if (plan.adds.length > 0) {
      await tx.destinationImage.createMany({
        data: plan.adds.map((add) => ({
          destinationId,
          url: add.row.url,
          caption: add.row.caption,
          sortOrder: add.sortOrder,
        })),
      });
    }
    if (plan.archiveIds.length > 0) {
      await tx.destinationImage.updateMany({
        where: { id: { in: plan.archiveIds }, destinationId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
  }

  private attractionData(row: CleanAttraction) {
    return { name: row.name, description: row.description, imageUrl: row.imageUrl };
  }

  private async touchDestination(
    tx: Prisma.TransactionClient,
    destinationId: string,
  ): Promise<void> {
    const updated = await tx.destination.updateMany({
      where: { id: destinationId, deletedAt: null },
      data: { updatedAt: new Date() },
    });
    if (updated.count !== 1) throw new NotFoundException(DESTINATION_NOT_FOUND_MESSAGE);
  }

  private readonly toAttraction = (row: {
    id: string;
    name: string;
    description: string;
    imageUrl: string | null;
    sortOrder: number;
  }): AdminAttractionDto => ({
    id: row.id,
    name: row.name,
    description: row.description,
    imageUrl: row.imageUrl,
    sortOrder: row.sortOrder,
  });

  private readonly toImage = (row: {
    id: string;
    url: string;
    caption: string | null;
    sortOrder: number;
  }): AdminDestinationImageDto => ({
    id: row.id,
    url: row.url,
    caption: row.caption,
    sortOrder: row.sortOrder,
  });
}
