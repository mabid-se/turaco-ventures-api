import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import { checkRunAccess, isAssignedToRun } from '../expenses/expenses.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ReplaceTripRunStaffDto } from './dto/trip-run-request.dto.js';
import type { TripRunDto, TripRunStaffOptionsDto } from './dto/trip-run-response.dto.js';
import {
  STAFF_NOT_ELIGIBLE_MESSAGE,
  TRIP_RUN_STAFF_ROLE,
  canBeOnRun,
  planStaffChange,
} from './trip-run-staff.logic.js';
import { LIVE_STAFF_USER_IDS } from './trip-run.mapper.js';
import { TRIP_RUN_NOT_FOUND_MESSAGE } from './trip-runs.logic.js';
import { TripRunsService } from './trip-runs.service.js';

/** M6-01b: the operations people on a trip run. */
@Injectable()
export class TripRunStaffService {
  private readonly logger = new Logger(TripRunStaffService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tripRuns: TripRunsService,
  ) {}

  /** AC-1 to AC-4: the list sent replaces the run's list, in one transaction. */
  async replace(
    runId: string,
    dto: ReplaceTripRunStaffDto,
    actor: SessionUser,
  ): Promise<TripRunDto> {
    const wanted = dto.userIds.map((id) => id.toLowerCase());
    const { add, remove } = await this.prisma.$transaction(async (tx) => {
      // Locks the run until the transaction ends, so two saves at once run one
      // after the other instead of both adding the same person.
      await tx.$queryRaw`SELECT id FROM trip_run WHERE id = ${runId}::uuid FOR UPDATE`;
      const run = await tx.tripRun.findFirst({
        where: { id: runId, deletedAt: null },
        select: { staff: LIVE_STAFF_USER_IDS },
      });
      if (run === null) {
        throw new NotFoundException(TRIP_RUN_NOT_FOUND_MESSAGE);
      }
      // Q6 A: the same "sees every run" test as expenses. Of the roles that
      // write trip runs only the super admin has it; operations must be on the run.
      const refusal = checkRunAccess({
        canSeeAllRuns: hasPermission(actor.role, 'expenses:read:all'),
        assigned: isAssignedToRun(run, actor.id),
      });
      if (refusal !== null) {
        throw new ForbiddenException(refusal);
      }
      const change = planStaffChange(
        run.staff.map((member) => member.userId),
        wanted,
      );
      await this.checkCanBeAdded(tx, change.add);
      await tx.tripRunStaff.updateMany({
        where: { tripRunId: runId, deletedAt: null, userId: { in: change.remove } },
        data: { deletedAt: new Date() },
      });
      await tx.tripRunStaff.createMany({
        data: change.add.map((userId) => ({ tripRunId: runId, userId, addedById: actor.id })),
      });
      return change;
    });
    this.logger.log(
      `Trip run staff replaced id=${runId} added=[${add.join(',')}] removed=[${remove.join(',')}] by=${actor.id}`,
    );
    return this.tripRuns.findOne(runId);
  }

  /** AC-7: active operations users, A to Z, not paged. */
  async options(): Promise<TripRunStaffOptionsDto> {
    const data = await this.prisma.user.findMany({
      where: { role: TRIP_RUN_STAFF_ROLE, isActive: true },
      select: { id: true, name: true, image: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return { data };
  }

  /** AC-3 (Q5 A): only people being added must be active operations users. */
  private async checkCanBeAdded(tx: Prisma.TransactionClient, userIds: string[]): Promise<void> {
    if (userIds.length === 0) {
      return;
    }
    const users = await tx.user.findMany({
      where: { id: { in: userIds } },
      select: { role: true, isActive: true },
    });
    if (users.length !== userIds.length || !users.every(canBeOnRun)) {
      throw new BadRequestException(STAFF_NOT_ELIGIBLE_MESSAGE);
    }
  }
}
