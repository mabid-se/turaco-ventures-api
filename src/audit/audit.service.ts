import { BadRequestException, Injectable } from '@nestjs/common';
import type { Role } from '../auth/permissions.js';
import { resolvePage } from '../common/http/page-query.dto.js';
import { pakistanDayEnd, pakistanDayStart } from '../expenses/expenses.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  buildAuditEntry,
  checkAuditRange,
  type AuditAction,
  type AuditDraft,
  type Snapshot,
} from './audit.logic.js';
import type { AuditLogListDto, ListAuditLogQueryDto } from './dto/audit-log.dto.js';

const ENTRY_SELECT = {
  id: true,
  createdAt: true,
  entity: true,
  entityId: true,
  action: true,
  summary: true,
  before: true,
  after: true,
  actor: { select: { id: true, name: true, role: true } },
} as const satisfies Prisma.AuditLogSelect;

function createdAtWhere(query: ListAuditLogQueryDto): Prisma.AuditLogWhereInput {
  if (query.from === undefined && query.to === undefined) {
    return {};
  }
  return {
    createdAt: {
      ...(query.from === undefined ? {} : { gte: pakistanDayStart(query.from) }),
      ...(query.to === undefined ? {} : { lt: pakistanDayEnd(query.to) }),
    },
  };
}

/** M7-01: the audit log. Entries are only ever added, never changed or removed. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Saves the entry with the transaction client of the change itself, so a
   * failed entry undoes the change (AC-6). An edit that changed nothing saves no entry.
   */
  async record(tx: Prisma.TransactionClient, draft: AuditDraft): Promise<void> {
    const entry = buildAuditEntry(draft);
    if (entry === null) {
      return;
    }
    await tx.auditLog.create({
      data: {
        ...entry,
        before: entry.before ?? undefined,
        after: entry.after ?? undefined,
      },
    });
  }

  async list(query: ListAuditLogQueryDto): Promise<AuditLogListDto> {
    const issues = checkAuditRange(query.from, query.to);
    if (issues.length > 0) {
      throw new BadRequestException({ message: 'Validation failed', errors: issues });
    }
    const { page, pageSize, skip, take } = resolvePage(query);
    const where: Prisma.AuditLogWhereInput = {
      entity: query.entity,
      entityId: query.entityId,
      actorId: query.actorId,
      ...createdAtWhere(query),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        select: ENTRY_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return {
      data: rows.map((row) => ({
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        actor: { id: row.actor.id, name: row.actor.name, role: row.actor.role as Role },
        entity: row.entity,
        entityId: row.entityId,
        action: row.action as AuditAction,
        summary: row.summary,
        before: row.before as Snapshot | null,
        after: row.after as Snapshot | null,
      })),
      meta: { page, pageSize, total },
    };
  }
}
