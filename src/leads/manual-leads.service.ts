import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateLeadDto } from './dto/create-lead.dto.js';
import type { LeadDetailResponseDto } from './dto/lead-detail-response.dto.js';
import {
  emptyLeadDetails,
  mergeLeadDetails,
  toDetailsPatch,
  type LeadDetails,
} from './lead-details.logic.js';
import { LeadDetailsService } from './lead-details.service.js';
import { nextLeadNumber } from './lead-number.js';
import {
  historyNoteRows,
  loadEligibleAssignee,
  readLeadDetail,
  toLeadColumns,
  toLeadItemRows,
} from './lead-writes.js';
import { ASSIGN_NOT_ALLOWED_MESSAGE } from './leads.logic.js';
import { creationNoteTexts } from './manual-lead.logic.js';

type Person = { id: string; name: string };

/** Leads that staff add by hand: calls, WhatsApp, walk-ins, Facebook, Instagram (M4-01). */
@Injectable()
export class ManualLeadsService {
  private readonly logger = new Logger(ManualLeadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly details: LeadDetailsService,
  ) {}

  async create(
    dto: CreateLeadDto,
    actor: SessionUser,
    requestId: string,
  ): Promise<LeadDetailResponseDto> {
    const canAssign = hasPermission(actor.role, 'leads:assign');
    if (dto.assignedToId !== undefined && !canAssign) {
      this.logger.warn(`Lead assign refused on create by=${actor.id} requestId=${requestId}`);
      throw new ForbiddenException(ASSIGN_NOT_ALLOWED_MESSAGE);
    }

    const phone = this.details.phone(dto) as string;
    const patch = toDetailsPatch(dto);
    const details = mergeLeadDetails(emptyLeadDetails(dto.name.trim(), phone), patch);
    await this.details.check(details, patch);

    const result = await this.prisma.$transaction((tx) =>
      this.save(tx, { dto, details, actor, canAssign }),
    );

    if (result.created) {
      const { id, leadNumber, source } = result.detail;
      this.logger.log(
        `Lead created leadId=${id} leadNumber=${leadNumber} source=${source} by=${actor.id}`,
      );
    }
    return result.detail;
  }

  /** Number, lead, items and history notes in one transaction (a failure saves nothing). */
  private async save(
    tx: Prisma.TransactionClient,
    input: { dto: CreateLeadDto; details: LeadDetails; actor: SessionUser; canAssign: boolean },
  ): Promise<{ created: boolean; detail: LeadDetailResponseDto }> {
    const { dto, details, actor, canAssign } = input;
    const existing = await this.findBySubmissionKey(tx, dto.submissionKey);
    if (existing !== null) {
      return { created: false, detail: await readLeadDetail(tx, existing) };
    }

    // Sales leads go to their creator (decision 32); admins choose or leave it empty.
    const assignee: Person | null = canAssign
      ? await this.chosenAssignee(tx, dto.assignedToId)
      : { id: actor.id, name: actor.name };

    const receivedAt = new Date();
    const leadNumber = await nextLeadNumber(tx, receivedAt);
    const lead = await tx.lead.create({
      data: {
        ...toLeadColumns(details),
        leadNumber,
        status: 'new',
        assignedToId: assignee?.id ?? null,
        submissionKey: dto.submissionKey ?? null,
        createdAt: receivedAt,
      },
      select: { id: true },
    });

    const items = toLeadItemRows(lead.id, details, ['hotel', 'vehicle'], receivedAt);
    if (items.length > 0) {
      await tx.leadItem.createMany({ data: items });
    }
    const texts = creationNoteTexts({
      creatorName: actor.name,
      source: details.source,
      assigneeName: assignee?.name ?? null,
    });
    await tx.leadNote.createMany({ data: historyNoteRows(lead.id, actor.id, texts, receivedAt) });

    return { created: true, detail: await readLeadDetail(tx, lead.id) };
  }

  /**
   * A repeated `submissionKey` (a double click or a retry) returns the first
   * lead. The lock queues two requests with the same key, so only one saves.
   */
  private async findBySubmissionKey(
    tx: Prisma.TransactionClient,
    submissionKey: string | undefined,
  ): Promise<string | null> {
    if (submissionKey === undefined) {
      return null;
    }
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${submissionKey})::bigint)`;
    const lead = await tx.lead.findUnique({ where: { submissionKey }, select: { id: true } });
    return lead?.id ?? null;
  }

  private async chosenAssignee(
    tx: Prisma.TransactionClient,
    assignedToId: string | null | undefined,
  ): Promise<Person | null> {
    if (assignedToId === undefined || assignedToId === null) {
      return null;
    }
    return loadEligibleAssignee(tx, assignedToId);
  }
}
