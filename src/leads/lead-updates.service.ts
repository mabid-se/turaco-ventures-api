import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { LeadDetailResponseDto } from './dto/lead-detail-response.dto.js';
import type { UpdateLeadDto } from './dto/update-lead.dto.js';
import { checkLeadAssignee } from './lead-assignee.logic.js';
import {
  changedDetailLabels,
  mergeLeadDetails,
  toDetailsPatch,
  type LeadDetailsPatch,
} from './lead-details.logic.js';
import { LeadDetailsService } from './lead-details.service.js';
import { leadScopeWhere } from './lead-filters.js';
import {
  DETAILS_STATE_SELECT,
  historyNoteRows,
  loadEligibleAssignee,
  readLeadDetail,
  replaceLeadItems,
  toLeadColumns,
  toLeadDetailsState,
  validationFailed,
} from './lead-writes.js';
import { PERSON_SELECT } from './lead.mapper.js';
import {
  ASSIGN_NOT_ALLOWED_MESSAGE,
  LEAD_NOT_FOUND_MESSAGE,
  describeLeadChange,
  historyNoteTexts,
  leadScope,
  type LeadScope,
  type LeadStatusValue,
} from './leads.logic.js';
import { checkSourceChange, detailsChangedNoteText } from './manual-lead.logic.js';

type Person = { id: string; name: string };
type Context = { actor: SessionUser; scope: LeadScope; patch: LeadDetailsPatch };
type DetailsChange = { data: ReturnType<typeof toLeadColumns> | null; labels: string[] };

/** M2-08: refuse a change that leaves a lead past `new` with nobody assigned. */
function assertLeadAssignee(
  status: LeadStatusValue,
  assignee: Person | null,
  dto: UpdateLeadDto,
): void {
  const issue = checkLeadAssignee({
    status,
    assigneeId: assignee === null ? null : assignee.id,
    unassignRequested: dto.assignedToId === null,
  });
  if (issue !== null) {
    throw validationFailed([issue]);
  }
}

/** Changes to a lead that exists: status, assignee, details (M4-01) and archive. */
@Injectable()
export class LeadUpdatesService {
  private readonly logger = new Logger(LeadUpdatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly details: LeadDetailsService,
  ) {}

  async update(
    id: string,
    dto: UpdateLeadDto,
    actor: SessionUser,
    requestId: string,
  ): Promise<LeadDetailResponseDto> {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw validationFailed([{ field: 'status', message: 'Send at least one field to change' }]);
    }
    // Before any database read: a caller without `leads:assign` learns nothing
    // about whether the lead exists from this refusal (M2-10, AC-7).
    if (dto.assignedToId !== undefined && !hasPermission(actor.role, 'leads:assign')) {
      this.logger.warn(`Lead assign refused leadId=${id} by=${actor.id} requestId=${requestId}`);
      throw new ForbiddenException(ASSIGN_NOT_ALLOWED_MESSAGE);
    }

    const phone = this.details.phone(dto);
    const patch = { ...toDetailsPatch(dto), ...(phone === undefined ? {} : { phone }) };
    const context: Context = { actor, scope: leadScope(actor), patch };
    const result = await this.prisma.$transaction((tx) => this.applyUpdate(tx, id, dto, context));

    if (result.changed.length > 0) {
      this.logger.log(`Lead updated leadId=${id} ${result.changed.join(' ')} by=${actor.id}`);
    }
    return result.detail;
  }

  /** Archive (soft delete): the lead leaves every list but keeps its number (AC-12). */
  async archive(id: string, actor: SessionUser): Promise<LeadDetailResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.lead.updateMany({
        where: { id, deletedAt: null, ...leadScopeWhere(leadScope(actor)) },
        data: { deletedAt: new Date() },
      });
      if (count === 0) {
        throw new NotFoundException(LEAD_NOT_FOUND_MESSAGE);
      }
      this.logger.log(`Lead archived leadId=${id} by=${actor.id}`);
      return readLeadDetail(tx, id);
    });
  }

  private async applyUpdate(
    tx: Prisma.TransactionClient,
    id: string,
    dto: UpdateLeadDto,
    context: Context,
  ): Promise<{ detail: LeadDetailResponseDto; changed: string[] }> {
    const current = await tx.lead.findFirst({
      where: { id, deletedAt: null, ...leadScopeWhere(context.scope) },
      select: {
        status: true,
        assignedToId: true,
        assignedTo: PERSON_SELECT,
        ...DETAILS_STATE_SELECT,
      },
    });
    if (current === null) {
      throw new NotFoundException(LEAD_NOT_FOUND_MESSAGE);
    }

    const nextAssignee = await this.resolveNextAssignee(tx, dto.assignedToId, current.assignedTo);
    const nextStatus = dto.status ?? current.status;
    assertLeadAssignee(nextStatus, nextAssignee, dto);
    const details = await this.applyDetails(tx, id, current, context.patch);

    // The change and its history notes are one transaction: never a change
    // without its note, or a note without the change.
    await tx.lead.update({
      where: { id },
      data: { status: dto.status, assignedToId: dto.assignedToId, ...details.data },
    });

    const texts = [
      ...(details.labels.length > 0 ? [detailsChangedNoteText(details.labels)] : []),
      ...historyNoteTexts({
        beforeStatus: current.status,
        afterStatus: nextStatus,
        beforeAssignee: current.assignedTo,
        afterAssignee: nextAssignee,
      }),
    ];
    if (texts.length > 0) {
      await tx.leadNote.createMany({ data: historyNoteRows(id, context.actor.id, texts) });
    }

    const changed = describeLeadChange({
      beforeStatus: current.status,
      afterStatus: nextStatus,
      beforeAssigneeId: current.assignedToId,
      afterAssigneeId: nextAssignee === null ? null : nextAssignee.id,
    });
    const fields = details.labels.length > 0 ? [`fields=${details.labels.join(',')}`] : [];
    return { detail: await readLeadDetail(tx, id), changed: [...changed, ...fields] };
  }

  /** Merges, checks and (when something really changed) writes the sent details. */
  private async applyDetails(
    tx: Prisma.TransactionClient,
    id: string,
    current: Parameters<typeof toLeadDetailsState>[0],
    patch: LeadDetailsPatch,
  ): Promise<DetailsChange> {
    if (Object.keys(patch).length === 0) {
      return { data: null, labels: [] };
    }
    const before = toLeadDetailsState(current);
    const after = mergeLeadDetails(before, patch);
    const sourceIssue = checkSourceChange(before.source, after.source);
    if (sourceIssue !== null) {
      throw validationFailed([sourceIssue]);
    }
    await this.details.check(after, patch);

    const labels = changedDetailLabels(before, after);
    const kinds = [
      ...(labels.includes('hotels') ? (['hotel'] as const) : []),
      ...(labels.includes('vehicles') ? (['vehicle'] as const) : []),
    ];
    await replaceLeadItems(tx, id, after, kinds);
    return { data: labels.length > 0 ? toLeadColumns(after) : null, labels };
  }

  private async resolveNextAssignee(
    tx: Prisma.TransactionClient,
    requested: string | null | undefined,
    current: Person | null,
  ): Promise<Person | null> {
    if (requested === undefined) {
      return current;
    }
    if (requested === null) {
      return null;
    }
    return loadEligibleAssignee(tx, requested);
  }
}
