import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { STAFF_ROLES, type StaffRole } from '../auth/permissions.js';
import type { Prisma, UserRole } from '../generated/prisma/client.js';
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
import type { UpdateStaffDto } from './dto/update-staff.dto.js';
import { checkStaffChange, STAFF_NOT_FOUND_MESSAGE, type StaffChangeIssue } from './staff.logic.js';

export const STAFF_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type StaffRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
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

  constructor(private readonly prisma: PrismaService) {}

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

    const { target, updated, sessionsRevoked } = await this.prisma.$transaction((tx) =>
      this.applyChange(tx, id, dto, actor),
    );

    this.logger.log(
      `Staff updated userId=${id} role=${target.role}->${updated.role} isActive=${target.isActive}->${updated.isActive} by=${actor.id} sessionsRevoked=${sessionsRevoked}`,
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
      select: { id: true, role: true, isActive: true },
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

    // Only deactivation ends sessions; a role change applies on the next
    // request because the guard reads the role from the database.
    let sessionsRevoked = 0;
    if (dto.isActive === false) {
      const deleted = await tx.session.deleteMany({ where: { userId: id } });
      sessionsRevoked = deleted.count;
    }

    return { target, updated, sessionsRevoked };
  }

  private buildWhere(query: ListStaffQueryDto): Prisma.UserWhereInput {
    const where: Prisma.UserWhereInput = { role: { in: [...STAFF_ROLES] } };
    if (query.role !== undefined) {
      where.role = query.role;
    }
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const search = query.q?.trim();
    if (search !== undefined && search.length > 0) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    return where;
  }
}
