import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { staffAuditAction } from '../audit/audit.logic.js';
import { AuditService } from '../audit/audit.service.js';
import type { SessionUser } from '../auth/auth.types.js';
import { phoneSearchDigits } from '../common/phone/phone.logic.js';
import { hasPermission, STAFF_ROLES, type StaffRole } from '../auth/permissions.js';
import type { Prisma, UserRole } from '../generated/prisma/client.js';
import { OPEN_LEAD_STATUSES } from '../leads/leads.logic.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  type ListStaffQueryDto,
} from './dto/list-staff-query.dto.js';
import type {
  StaffListResponseDto,
  StaffMemberResponseDto,
} from './dto/staff-member-response.dto.js';
import type { StaffOptionsResponseDto } from './dto/staff-option-response.dto.js';
import type { UpdateStaffDto } from './dto/update-staff.dto.js';
import { resolveStaffActive, resolveStaffRoles } from './staff-list.logic.js';
import {
  checkStaffChange,
  leadEligibilityLoss,
  STAFF_NOT_FOUND_MESSAGE,
  unassignNoteText,
  type StaffChangeIssue,
} from './staff.logic.js';

export const STAFF_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  image: true,
  role: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type StaffRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  image: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
};

/** Prisma models never leave the service; the response DTO is built here. */
export function toStaffMember(row: StaffRow): StaffMemberResponseDto {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    image: row.image,
    // Lists and updates only ever reach staff roles; `customer` is refused first.
    role: row.role as StaffRole,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

function issueToException(issue: StaffChangeIssue): HttpException {
  return issue.status === 404
    ? new NotFoundException(issue.message)
    : new ConflictException(issue.message);
}

@Injectable()
export class StaffService {
  private readonly logger = new Logger(StaffService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * The assignee picker (M2-13): active staff who can hold leads. The roles come
   * from the permission matrix (`leads:update`), the same rule the assignee
   * check uses, so the list and the check never disagree.
   */
  async findOptions(): Promise<StaffOptionsResponseDto> {
    const roles = STAFF_ROLES.filter((role) => hasPermission(role, 'leads:update'));
    const rows = await this.prisma.user.findMany({
      where: { isActive: true, role: { in: roles } },
      select: { id: true, name: true, image: true, role: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return {
      data: rows.map((row) => ({
        id: row.id,
        name: row.name,
        image: row.image,
        role: row.role as StaffRole,
      })),
    };
  }

  async findAll(query: ListStaffQueryDto): Promise<StaffListResponseDto> {
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = this.buildWhere(query);

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: STAFF_SELECT,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { data: rows.map(toStaffMember), meta: { page, pageSize, total } };
  }

  async update(
    id: string,
    dto: UpdateStaffDto,
    actor: SessionUser,
  ): Promise<StaffMemberResponseDto> {
    this.assertSomethingToChange(dto);

    const { target, updated, sessionsRevoked, leadsUnassigned } = await this.prisma.$transaction(
      (tx) => this.applyChange(tx, id, dto, actor),
    );

    this.logger.log(
      `Staff updated userId=${id} role=${target.role}->${updated.role} isActive=${target.isActive}->${updated.isActive} by=${actor.id} sessionsRevoked=${sessionsRevoked} leadsUnassigned=${leadsUnassigned}`,
    );

    return toStaffMember(updated);
  }

  private assertSomethingToChange(dto: UpdateStaffDto): void {
    if (dto.role !== undefined || dto.isActive !== undefined) {
      return;
    }
    throw new BadRequestException({
      message: 'Validation failed',
      errors: [{ field: 'role', message: 'at least one of role or isActive is required' }],
    });
  }

  private async applyChange(
    tx: Prisma.TransactionClient,
    id: string,
    dto: UpdateStaffDto,
    actor: SessionUser,
  ) {
    const target = await tx.user.findUnique({
      where: { id },
      select: { id: true, name: true, role: true, isActive: true },
    });
    if (target === null) {
      throw new NotFoundException(STAFF_NOT_FOUND_MESSAGE);
    }

    const activeSuperAdminCount = await tx.user.count({
      where: { role: 'super_admin', isActive: true },
    });
    const issue = checkStaffChange({
      targetId: target.id,
      actorId: actor.id,
      targetRole: target.role,
      targetIsActive: target.isActive,
      requestedRole: dto.role,
      requestedIsActive: dto.isActive,
      activeSuperAdminCount,
    });
    if (issue !== null) {
      throw issueToException(issue);
    }

    const updated = await tx.user.update({
      where: { id },
      data: { role: dto.role, isActive: dto.isActive },
      select: STAFF_SELECT,
    });
    await this.recordChange(tx, target, updated, actor);

    // Only deactivation ends sessions; a role change applies on the next
    // request because the guard reads the role from the database.
    let sessionsRevoked = 0;
    if (dto.isActive === false) {
      const deleted = await tx.session.deleteMany({ where: { userId: id } });
      sessionsRevoked = deleted.count;
    }

    const leadsUnassigned = await this.unassignOpenLeads(tx, target, dto, actor);

    return { target, updated, sessionsRevoked, leadsUnassigned };
  }

  /** M7-01 AC-1: one audit entry, in the same transaction; none when nothing changed. */
  private async recordChange(
    tx: Prisma.TransactionClient,
    target: { id: string; name: string; role: UserRole; isActive: boolean },
    updated: { role: UserRole; isActive: boolean },
    actor: SessionUser,
  ): Promise<void> {
    const before = { role: target.role, isActive: target.isActive };
    await this.audit.record(tx, {
      entity: 'user',
      entityId: target.id,
      actorId: actor.id,
      action: staffAuditAction(before, updated),
      subject: target.name,
      before,
      after: { role: updated.role, isActive: updated.isActive },
    });
  }

  /**
   * M2-10 AC-11: a person who can no longer hold leads gives up their open ones
   * in the same transaction as the staff change. Closed leads keep them for
   * later sales reports; an admin picks the new assignee.
   */
  private async unassignOpenLeads(
    tx: Prisma.TransactionClient,
    target: { id: string; name: string; role: UserRole; isActive: boolean },
    dto: UpdateStaffDto,
    actor: SessionUser,
  ): Promise<number> {
    const loss = leadEligibilityLoss({
      targetRole: target.role,
      targetIsActive: target.isActive,
      requestedRole: dto.role,
      requestedIsActive: dto.isActive,
    });
    if (loss === null) {
      return 0;
    }

    // One statement finds and unassigns, so a lead an admin reassigns at the
    // same moment is never wiped, and only the leads really changed get a note.
    const leads = await tx.lead.updateManyAndReturn({
      where: {
        assignedToId: target.id,
        deletedAt: null,
        status: { in: [...OPEN_LEAD_STATUSES] },
      },
      data: { assignedToId: null },
      select: { id: true },
    });
    if (leads.length === 0) {
      return 0;
    }

    const text = unassignNoteText(target.name, loss);
    await tx.leadNote.createMany({
      data: leads.map((lead) => ({
        leadId: lead.id,
        authorId: actor.id,
        text,
        kind: 'history' as const,
      })),
    });
    return leads.length;
  }

  private buildWhere(query: ListStaffQueryDto): Prisma.UserWhereInput {
    // Customers never appear: the roles always come from the staff roles.
    const where: Prisma.UserWhereInput = {
      role: { in: resolveStaffRoles(query.role, query.roleMode) },
    };
    const active = resolveStaffActive(query.status, query.statusMode);
    if (active !== null && active.length === 1) {
      where.isActive = active[0];
    }
    if (active !== null && active.length === 0) {
      // Both statuses excluded: no row can match.
      where.id = { in: [] };
    }

    const search = query.q?.trim();
    if (search !== undefined && search.length > 0) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
      // Same phone rule as leads and vendors; only the main phone (M2-15 Q1 A).
      const digits = phoneSearchDigits(search);
      if (digits !== null) {
        where.OR.push({ phone: { contains: digits } });
      }
    }

    return where;
  }
}
