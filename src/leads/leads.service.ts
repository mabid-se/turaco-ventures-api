import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateLeadNoteDto, LeadNoteResponseDto } from './dto/create-lead-note.dto.js';
import type { LeadDetailResponseDto } from './dto/lead-detail-response.dto.js';
import type { LeadListResponseDto } from './dto/lead-response.dto.js';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  type ListLeadsQueryDto,
} from './dto/list-leads-query.dto.js';
import { buildLeadListWhere, buildLeadOrderBy, leadScopeWhere } from './lead-filters.js';
import {
  resolveAssigneeSelection,
  resolveCitySelection,
  resolveLeadSort,
  resolveTripSelection,
  type ValueSelection,
} from './lead-list.logic.js';
import {
  DETAIL_SELECT,
  LIST_SELECT,
  PERSON_SELECT,
  toCreatedLeadNote,
  toLeadDetail,
  toLeadListItem,
} from './lead.mapper.js';
import {
  LEAD_NOT_FOUND_MESSAGE,
  checkDateFilters,
  leadScope,
  normalizeNoteText,
} from './leads.logic.js';

function validationError(field: string, message: string): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors: [{ field, message }] });
}

/** Reads and staff notes. Changes to a lead live in `LeadUpdatesService` (M4-01). */
@Injectable()
export class LeadsService {
  private readonly logger = new Logger(LeadsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListLeadsQueryDto, actor: SessionUser): Promise<LeadListResponseDto> {
    this.assertValidDates(query);
    const where = buildLeadListWhere({
      query,
      assignee: resolveAssigneeSelection(query.assignee, actor.id),
      trip: resolveTripSelection(query.trip),
      cityIs: await this.citySelection(query.cityIs),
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
        orderBy: buildLeadOrderBy(resolveLeadSort(query.sort, query.order)),
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return { data: rows.map((row) => toLeadListItem(row)), meta: { page, pageSize, total } };
  }

  /**
   * M4-14: the exact city filter compares trimmed, any case, but cities are
   * stored as typed, so it reads the stored spellings (one row per spelling)
   * and matches them in `resolveCitySelection`.
   */
  private async citySelection(values: string[] | undefined): Promise<ValueSelection | null> {
    if (values === undefined || values.length === 0) {
      return null;
    }
    const groups = await this.prisma.lead.groupBy({
      by: ['city'],
      where: { city: { not: null } },
    });
    const stored = groups.flatMap((group) => (group.city === null ? [] : [group.city]));
    return resolveCitySelection(values, stored);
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
      data: { leadId: id, authorId: actor.id, text, kind: 'staff' },
      select: { id: true, text: true, kind: true, createdAt: true, author: PERSON_SELECT },
    });

    this.logger.log(`Lead note added leadId=${id} noteId=${note.id} by=${actor.id}`);
    // The author was just set from the session, so it is never null here.
    return toCreatedLeadNote({
      ...note,
      author: note.author ?? { id: actor.id, name: actor.name, image: null },
    });
  }

  private assertValidDates(query: ListLeadsQueryDto): void {
    const issues = checkDateFilters(query);
    if (issues.length > 0) {
      throw new BadRequestException({ message: 'Validation failed', errors: issues });
    }
  }
}
