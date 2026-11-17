import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateLeadNoteDto, LeadNoteResponseDto } from './dto/create-lead-note.dto.js';
import type { LeadDetailResponseDto } from './dto/lead-detail-response.dto.js';
import type { LeadListResponseDto } from './dto/lead-response.dto.js';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  type ListLeadsQueryDto,
} from './dto/list-leads-query.dto.js';
import type { UpdateLeadDto } from './dto/update-lead.dto.js';
import { checkLeadAssignee } from './lead-assignee.logic.js';
import { buildLeadListWhere, leadScopeWhere } from './lead-filters.js';
import { toCreatedLeadNote, toLeadDetail, toLeadListItem } from './lead.mapper.js';
import {
  ASSIGNEE_INELIGIBLE_MESSAGE,
  ASSIGN_NOT_ALLOWED_MESSAGE,
  LEAD_NOT_FOUND_MESSAGE,
  checkAssignee,
  checkDateFilters,
  describeLeadChange,
  historyNoteTexts,
  leadScope,
  normalizeNoteText,
  resolveAssigneeFilter,
  type AssigneeFilter,
  type LeadScope,
  type LeadStatusValue,
} from './leads.logic.js';

const PERSON_SELECT = { select: { id: true, name: true } } as const;

export const LIST_SELECT = {
  id: true,
  name: true,
  phone: true,
  preferredContact: true,
  requestType: true,
  source: true,
  status: true,
  city: true,
  destinationText: true,
  travelStartDate: true,
  adults: true,
  children: true,
  createdAt: true,
  trip: { select: { id: true, title: true, slug: true } },
  destination: { select: { id: true, name: true, slug: true } },
  assignedTo: PERSON_SELECT,
} satisfies Prisma.LeadSelect;

export const DETAIL_SELECT = {
  ...LIST_SELECT,
  email: true,
  category: true,
  startCity: true,
  travelEndDate: true,
  days: true,
  notes: true,
  updatedAt: true,
  departure: { select: { id: true, startDate: true } },
  user: { select: { id: true, name: true, email: true } },
  items: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      kind: true,
      rooms: true,
      vehicles: true,
      hotel: PERSON_SELECT,
      roomType: PERSON_SELECT,
      vehicle: PERSON_SELECT,
    },
  },
  leadNotes: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, text: true, createdAt: true, author: PERSON_SELECT },
  },
} satisfies Prisma.LeadSelect;

function validationError(field: string, message: string): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: [{ field, message }] });
}

/** M2-08: refuse a change that leaves a lead past `new` with nobody assigned. */
function assertLeadAssignee(
  status: LeadStatusValue,
  assignee: { id: string } | null,
  dto: UpdateLeadDto,
): void {
  const issue = checkLeadAssignee({
    status,
    assigneeId: assignee === null ? null : assignee.id,
    unassignRequested: dto.assignedToId === null,
  });
  if (issue !== null) {
    throw validationError(issue.field, issue.message);
  }
}

@Injectable()
export class LeadsService {
  private readonly logger = new Logger(LeadsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListLeadsQueryDto, actor: SessionUser): Promise<LeadListResponseDto> {
    this.assertValidDates(query);
    const assignee = this.resolveAssignee(query.assignee);
    const where = buildLeadListWhere({
      query,
      actorId: actor.id,
      assignee,
      scope: leadScope(actor),
    });
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;

    // One read transaction, so `total` and `data` always agree.
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.lead.count({ where }),
      this.prisma.lead.findMany({
        where,
        select: LIST_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return { data: rows.map((row) => toLeadListItem(row)), meta: { page, pageSize, total } };
  }

  async findOne(id: string, actor: SessionUser): Promise<LeadDetailResponseDto> {
    const row = await this.prisma.lead.findFirst({
      where: { id, deletedAt: null, ...leadScopeWhere(leadScope(actor)) },
      select: DETAIL_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(LEAD_NOT_FOUND_MESSAGE);
    }
    return toLeadDetail(row);
  }

  async update(
    id: string,
    dto: UpdateLeadDto,
    actor: SessionUser,
    requestId: string,
  ): Promise<LeadDetailResponseDto> {
    this.assertSomethingToChange(dto);
    // Before any database read: a caller without `leads:assign` learns nothing
    // about whether the lead exists from this refusal (M2-10, AC-7).
    if (dto.assignedToId !== undefined && !hasPermission(actor.role, 'leads:assign')) {
      this.logger.warn(`Lead assign refused leadId=${id} by=${actor.id} requestId=${requestId}`);
      throw new ForbiddenException(ASSIGN_NOT_ALLOWED_MESSAGE);
    }

    const scope = leadScope(actor);
    const result = await this.prisma.$transaction((tx) =>
      this.applyUpdate(tx, id, dto, { actor, scope }),
    );

    if (result.changed.length > 0) {
      this.logger.log(`Lead updated leadId=${id} ${result.changed.join(' ')} by=${actor.id}`);
    }

    return result.detail;
  }

  private async applyUpdate(
    tx: Prisma.TransactionClient,
    id: string,
    dto: UpdateLeadDto,
    context: { actor: SessionUser; scope: LeadScope },
  ): Promise<{ detail: LeadDetailResponseDto; changed: string[] }> {
    const current = await tx.lead.findFirst({
      where: { id, deletedAt: null, ...leadScopeWhere(context.scope) },
      select: {
        id: true,
        status: true,
        assignedToId: true,
        assignedTo: PERSON_SELECT,
      },
    });
    if (current === null) {
      throw new NotFoundException(LEAD_NOT_FOUND_MESSAGE);
    }

    const nextAssignee = await this.resolveNextAssignee(tx, dto.assignedToId, current.assignedTo);
    const nextStatus = dto.status ?? current.status;
    assertLeadAssignee(nextStatus, nextAssignee, dto);

    // The change and its history notes are one transaction: never a change
    // without its note, or a note without the change.
    await tx.lead.update({
      where: { id },
      data: { status: dto.status, assignedToId: dto.assignedToId },
    });

    const texts = historyNoteTexts({
      beforeStatus: current.status,
      afterStatus: nextStatus,
      beforeAssignee: current.assignedTo,
      afterAssignee: nextAssignee,
    });
    if (texts.length > 0) {
      await tx.leadNote.createMany({
        data: texts.map((text) => ({ leadId: id, authorId: context.actor.id, text })),
      });
    }

    const row = await tx.lead.findFirstOrThrow({ where: { id }, select: DETAIL_SELECT });
    return {
      detail: toLeadDetail(row),
      changed: describeLeadChange({
        beforeStatus: current.status,
        afterStatus: nextStatus,
        beforeAssigneeId: current.assignedToId,
        afterAssigneeId: nextAssignee === null ? null : nextAssignee.id,
      }),
    };
  }

  async addNote(
    id: string,
    dto: CreateLeadNoteDto,
    actor: SessionUser,
  ): Promise<LeadNoteResponseDto> {
    const text = normalizeNoteText(dto.text);
    if (text === null) {
      throw validationError('text', 'Write a note first');
    }

    const lead = await this.prisma.lead.findFirst({
      where: { id, deletedAt: null, ...leadScopeWhere(leadScope(actor)) },
      select: { id: true },
    });
    if (lead === null) {
      throw new NotFoundException(LEAD_NOT_FOUND_MESSAGE);
    }

    const note = await this.prisma.leadNote.create({
      data: { leadId: id, authorId: actor.id, text },
      select: { id: true, text: true, createdAt: true },
    });

    this.logger.log(`Lead note added leadId=${id} noteId=${note.id} by=${actor.id}`);
    return toCreatedLeadNote({ ...note, author: { id: actor.id, name: actor.name } });
  }

  private async resolveNextAssignee(
    tx: Prisma.TransactionClient,
    requested: string | null | undefined,
    current: { id: string; name: string } | null,
  ): Promise<{ id: string; name: string } | null> {
    if (requested === undefined) {
      return current;
    }
    if (requested === null) {
      return null;
    }
    return this.loadEligibleAssignee(tx, requested);
  }

  private async loadEligibleAssignee(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<{ id: string; name: string }> {
    const candidate = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, role: true, isActive: true },
    });
    if (candidate === null || !checkAssignee(candidate)) {
      throw validationError('assignedToId', ASSIGNEE_INELIGIBLE_MESSAGE);
    }
    return { id: candidate.id, name: candidate.name };
  }

  private assertSomethingToChange(dto: UpdateLeadDto): void {
    if (dto.status !== undefined || dto.assignedToId !== undefined) {
      return;
    }
    throw validationError('status', 'at least one of status or assignedToId is required');
  }

  private assertValidDates(query: ListLeadsQueryDto): void {
    const issues = checkDateFilters(query);
    if (issues.length > 0) {
      throw new BadRequestException({ message: 'Validation failed', errors: issues });
    }
  }

  private resolveAssignee(value: string | undefined): AssigneeFilter {
    const assignee = resolveAssigneeFilter(value);
    if (assignee === null) {
      throw validationError('assignee', 'assignee must be me, none or a user id');
    }
    return assignee;
  }
}
