import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import { AppConfigService } from '../config/app-config.service.js';
import type { LeadStatus, Prisma } from '../generated/prisma/client.js';
import { leadScopeWhere } from '../leads/lead-filters.js';
import { historyNoteRows, validationFailed } from '../leads/lead-writes.js';
import { historyNoteTexts, LEAD_NOT_FOUND_MESSAGE, leadScope } from '../leads/leads.logic.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  type ListQuotationsQueryDto,
} from './dto/list-quotations-query.dto.js';
import type { CreateQuotationDto, UpdateQuotationDto } from './dto/quotation-input.dto.js';
import type { QuotationItemInputDto } from './dto/quotation-item-input.dto.js';
import type {
  QuotationDetailDto,
  QuotationListResponseDto,
  QuotationPreviewDto,
} from './dto/quotation-response.dto.js';
import { priceQuotation, type QuotationPrice } from './pricing.js';
import {
  copiedPlanData,
  newPlanData,
  PLAN_SELECT,
  planColumns,
  replacePlanLists,
} from './quotation-plan.js';
import { resolveLines, type LineChoice } from './quotation-lines.js';
import {
  buildQuotationListWhere,
  nextQuotationNumber,
  quotationScopeWhere,
} from './quotation-queries.js';
import {
  DETAIL_SELECT,
  fromDateOnly,
  ITEM_SELECT,
  LIST_SELECT,
  copyRow,
  savedChoices,
  toItemRows,
  toQuotationDetail,
  toQuotationListItem,
  toQuotationPreview,
  type ItemRow,
} from './quotation.mapper.js';
import {
  checkValidUntil,
  defaultValidUntil,
  leadStatusAfterQuotation,
  NOT_DRAFT_MESSAGE,
  QUOTATION_NOT_FOUND_MESSAGE,
  quotationCreatedNote,
  totalsForLines,
  type QuotationTotals,
} from './quotations.logic.js';

type Client = Prisma.TransactionClient;
type Actor = SessionUser;

/** Staff quotations (M4-03): preview, create, list, read, change a draft, duplicate. */
@Injectable()
export class QuotationsService {
  private readonly logger = new Logger(QuotationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async preview(dto: CreateQuotationDto, actor: Actor): Promise<QuotationPreviewDto> {
    await this.findLead(dto.leadId, actor);
    const price = await this.price(asChoices(dto.items), dto.discount, dto.travelStartDate ?? null);
    return toQuotationPreview(price, this.canSeeCost(actor));
  }

  async create(dto: CreateQuotationDto, actor: Actor): Promise<QuotationDetailDto> {
    const today = toPakistanDateOnly(new Date());
    this.assertValidUntil(dto.validUntil, today);
    const lead = await this.findLead(dto.leadId, actor);
    const price = await this.price(asChoices(dto.items), dto.discount, dto.travelStartDate ?? null);

    const id = await this.prisma.$transaction(async (tx) => {
      const at = new Date();
      const number = await nextQuotationNumber(tx, at);
      const quotation = await tx.quotation.create({
        data: {
          number,
          leadId: lead.id,
          userId: lead.userId,
          createdById: actor.id,
          type: dto.type,
          travelStartDate: dto.travelStartDate ? fromDateOnly(dto.travelStartDate) : null,
          validUntil: fromDateOnly(dto.validUntil ?? defaultValidUntil(today)),
          ...this.totalColumns(price),
          notes: dto.notes ?? null,
          ...newPlanData(dto),
          createdAt: at,
          items: { createMany: { data: toItemRows(asChoices(dto.items), price.lines) } },
        },
        select: { id: true },
      });
      await this.moveLead(tx, { lead, number, actor, at });
      return quotation.id;
    });
    return this.readAndLog('created', id, actor);
  }

  async findAll(query: ListQuotationsQueryDto, actor: Actor): Promise<QuotationListResponseDto> {
    const today = toPakistanDateOnly(new Date());
    const where = buildQuotationListWhere(query, actor, today);
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    // One read transaction, so `total` and `data` always agree.
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.quotation.count({ where }),
      this.prisma.quotation.findMany({
        where,
        select: LIST_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    const data = rows.map((row) => toQuotationListItem(row, today));
    return { data, meta: { page, pageSize, total } };
  }

  async findOne(id: string, actor: Actor): Promise<QuotationDetailDto> {
    const row = await this.prisma.quotation.findFirst({
      where: { id, deletedAt: null, ...quotationScopeWhere(actor) },
      select: DETAIL_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(QUOTATION_NOT_FOUND_MESSAGE);
    }
    const today = toPakistanDateOnly(new Date());
    return toQuotationDetail(row, this.canSeeCost(actor), today, this.config.webUrl);
  }

  async update(id: string, dto: UpdateQuotationDto, actor: Actor): Promise<QuotationDetailDto> {
    const current = await this.findOwn(id, actor);
    if (current.status !== 'draft') {
      throw new ConflictException(NOT_DRAFT_MESSAGE);
    }
    this.assertValidUntil(dto.validUntil, toPakistanDateOnly(new Date()));

    const { rows, totals } = await this.changedLines(current, dto);
    const { travelStartDate, validUntil } = dto;
    // The quotation row first: it locks the quotation, so two saves at once queue.
    await this.prisma.$transaction(async (tx) => {
      await tx.quotation.update({
        where: { id },
        data: {
          type: dto.type,
          validUntil: validUntil === undefined ? undefined : fromDateOnly(validUntil),
          notes: dto.notes,
          travelStartDate: travelStartDate ? fromDateOnly(travelStartDate) : travelStartDate,
          ...planColumns(dto),
          ...totals,
        },
      });
      if (rows !== null) {
        await tx.quotationItem.deleteMany({ where: { quotationId: id } });
        await tx.quotationItem.createMany({
          data: rows.map((row) => ({ ...row, quotationId: id })),
        });
      }
      await replacePlanLists(tx, id, current.days, dto);
    });
    return this.readAndLog('changed', id, actor);
  }

  async duplicate(id: string, actor: Actor): Promise<QuotationDetailDto> {
    const original = await this.findOwn(id, actor);
    if (original.leadDeleted) {
      // Q4 A: an archived lead gets no new quotation.
      throw new NotFoundException(LEAD_NOT_FOUND_MESSAGE);
    }
    const today = toPakistanDateOnly(new Date());

    const copyId = await this.prisma.$transaction(async (tx) => {
      const at = new Date();
      const copy = await tx.quotation.create({
        data: {
          number: await nextQuotationNumber(tx, at),
          leadId: original.leadId,
          userId: original.userId,
          createdById: actor.id,
          type: original.type,
          travelStartDate:
            original.travelStartDate === null ? null : fromDateOnly(original.travelStartDate),
          validUntil: fromDateOnly(defaultValidUntil(today)),
          subtotal: original.subtotal,
          discount: original.discount,
          total: original.total,
          costTotal: original.costTotal,
          notes: original.notes,
          ...copiedPlanData(original),
          createdAt: at,
          items: { createMany: { data: original.items.map(copyRow) } },
        },
        select: { id: true },
      });
      return copy.id;
    });
    return this.readAndLog('duplicated', copyId, actor);
  }

  /** The totals after a change, and the lines to save when they are priced again. */
  private async changedLines(
    current: { items: ItemRow[]; discount: number; travelStartDate: string | null },
    dto: UpdateQuotationDto,
  ) {
    const discount = dto.discount ?? current.discount;
    if (dto.items === undefined && dto.travelStartDate === undefined) {
      // Lines keep their saved prices (Q2 A); only the totals follow the discount.
      const result = totalsForLines(current.items, discount);
      if (!result.ok) throw validationFailed([result.issue]);
      return { rows: null, totals: this.totalColumns(result.totals) };
    }
    // New lines or a new travel day: every line is priced again (AC-5).
    const choices = dto.items === undefined ? savedChoices(current.items) : asChoices(dto.items);
    const travelStartDate =
      dto.travelStartDate === undefined ? current.travelStartDate : dto.travelStartDate;
    const price = await this.price(choices, discount, travelStartDate);
    return { rows: toItemRows(choices, price.lines), totals: this.totalColumns(price) };
  }

  private canSeeCost(actor: Actor): boolean {
    return hasPermission(actor.role, 'rates:cost-price');
  }

  private assertValidUntil(value: string | undefined, today: string): void {
    const issue = value === undefined ? null : checkValidUntil(value, today);
    if (issue !== null) throw validationFailed([issue]);
  }

  /** The lead to quote: not archived and, for sales, assigned to them. */
  private async findLead(leadId: string, actor: Actor) {
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, deletedAt: null, ...leadScopeWhere(leadScope(actor)) },
      select: { id: true, status: true, userId: true },
    });
    if (lead === null) {
      throw new NotFoundException(LEAD_NOT_FOUND_MESSAGE);
    }
    return lead;
  }

  /** The quotation the caller may see, with its saved lines. */
  private async findOwn(id: string, actor: Actor) {
    const row = await this.prisma.quotation.findFirst({
      where: { id, deletedAt: null, ...quotationScopeWhere(actor) },
      include: {
        items: { orderBy: { position: 'asc' }, select: ITEM_SELECT },
        days: PLAN_SELECT.days,
        inclusions: PLAN_SELECT.inclusions,
      },
    });
    if (row === null) {
      throw new NotFoundException(QUOTATION_NOT_FOUND_MESSAGE);
    }
    const lead = await this.prisma.lead.findUniqueOrThrow({
      where: { id: row.leadId },
      select: { deletedAt: true },
    });
    const travelStartDate = row.travelStartDate?.toISOString().slice(0, 10) ?? null;
    return { ...row, travelStartDate, leadDeleted: lead.deletedAt !== null };
  }

  /** AC-10 first (every refused line), then the M4-02 pricing rules. */
  private async price(
    choices: readonly LineChoice[],
    discount: number,
    travelStartDate: string | null,
  ): Promise<QuotationPrice> {
    const resolved = await resolveLines(this.prisma, choices);
    if (!resolved.ok) throw validationFailed(resolved.issues);
    const result = priceQuotation({
      lines: resolved.lines,
      discount,
      travelStartDate,
      quotationDate: toPakistanDateOnly(new Date()),
    });
    if (!result.ok) throw validationFailed([result.issue]);
    return result.price;
  }

  private totalColumns(price: QuotationTotals) {
    const { subtotal, discount, total, costTotal } = price;
    return { subtotal, discount, total, costTotal };
  }

  /** AC-4: `new` and `in_discussion` become `quoted`; every create adds its note. */
  private async moveLead(
    tx: Client,
    input: {
      lead: { id: string; status: LeadStatus };
      number: string;
      actor: Actor;
      at: Date;
    },
  ): Promise<void> {
    const { lead, number, actor, at } = input;
    const after = leadStatusAfterQuotation(lead.status);
    const texts = historyNoteTexts({
      beforeStatus: lead.status,
      afterStatus: after,
      beforeAssignee: null,
      afterAssignee: null,
    });
    if (after !== lead.status) {
      await tx.lead.update({ where: { id: lead.id }, data: { status: after } });
    }
    await tx.leadNote.createMany({
      data: historyNoteRows(lead.id, actor.id, [...texts, quotationCreatedNote(number)], at),
    });
  }

  private async readAndLog(action: string, id: string, actor: Actor): Promise<QuotationDetailDto> {
    const detail = await this.findOne(id, actor);
    this.logger.log(`Quotation ${action} quotationId=${id} number=${detail.number} by=${actor.id}`);
    return detail;
  }
}

/**
 * The validated lines. The DTO's `ValidateIf` rules require every field of a
 * line's kind, so each line already has the shape of its `LineChoice`.
 */
function asChoices(items: readonly QuotationItemInputDto[]): LineChoice[] {
  return items as LineChoice[];
}
