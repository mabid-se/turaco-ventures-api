import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuthService } from '../auth/auth.service.js';
import type { SessionUser } from '../auth/auth.types.js';
import type { StaffRole } from '../auth/permissions.js';
import { AppConfigService } from '../config/app-config.service.js';
import type { Prisma, UserRole } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AcceptStaffInviteResponseDto } from './dto/accept-staff-invite-response.dto.js';
import type { AcceptStaffInviteDto } from './dto/accept-staff-invite.dto.js';
import type { CreateStaffInviteDto } from './dto/create-staff-invite.dto.js';
import type { CreatedStaffInviteResponseDto } from './dto/created-staff-invite-response.dto.js';
import type { ListStaffInvitesQueryDto } from './dto/list-staff-invites-query.dto.js';
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE } from './dto/list-staff-query.dto.js';
import type { PublicStaffInviteResponseDto } from './dto/public-staff-invite-response.dto.js';
import type { StaffInviteListResponseDto } from './dto/staff-invite-response.dto.js';
import { createInviteToken, hashInviteToken } from './invite-token.js';
import {
  INVITE_SELECT,
  MAX_TRANSACTION_ATTEMPTS,
  isRetryableTransactionError,
  isUniqueClash,
  toStaffInvite,
  type AcceptResult,
  type AcceptTransactionInput,
  type InviteRecordRow,
} from './staff-invite.mapper.js';
import {
  ACCOUNT_EXISTS_MESSAGE,
  INVITE_ACCEPTED_MESSAGE,
  INVITE_EXPIRED_MESSAGE,
  INVITE_INVALID_MESSAGE,
  INVITE_NOT_FOUND_MESSAGE,
  buildInviteUrl,
  inviteExpiry,
  inviteStatus,
  normalizeEmail,
} from './staff.logic.js';

@Injectable()
export class StaffInvitesService {
  private readonly logger = new Logger(StaffInvitesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly authService: AuthService,
  ) {}

  async create(
    dto: CreateStaffInviteDto,
    actor: SessionUser,
  ): Promise<CreatedStaffInviteResponseDto> {
    const email = normalizeEmail(dto.email);
    const now = new Date();
    const token = createInviteToken();
    const expiresAt = inviteExpiry(now);

    const invite = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });
      if (existing !== null) {
        throw new ConflictException(ACCOUNT_EXISTS_MESSAGE);
      }

      // One live link per email: the old one stops working at this moment.
      await tx.staffInvite.updateMany({
        where: { email, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
        data: { revokedAt: now },
      });

      return tx.staffInvite.create({
        data: {
          email,
          role: dto.role,
          tokenHash: token.hash,
          expiresAt,
          invitedById: actor.id,
        },
        select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
      });
    });

    const inviteUrl = buildInviteUrl(this.config.webUrl, token.token);
    // A failed send never undoes the invite: the caller still gets `inviteUrl`.
    await this.authService.emailSender.sendStaffInviteEmail({
      to: email,
      url: inviteUrl,
      token: token.token,
      expiresAt,
    });

    this.logger.log(
      `Staff invite created inviteId=${invite.id} role=${invite.role} invitedBy=${actor.id}`,
    );

    return {
      id: invite.id,
      email: invite.email,
      role: invite.role as StaffRole,
      status: 'pending',
      expiresAt: invite.expiresAt.toISOString(),
      createdAt: invite.createdAt.toISOString(),
      invitedBy: { id: actor.id, name: actor.name },
      inviteUrl,
    };
  }

  async findAll(query: ListStaffInvitesQueryDto): Promise<StaffInviteListResponseDto> {
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const now = new Date();
    const where: Prisma.StaffInviteWhereInput = { acceptedAt: null, revokedAt: null };

    if (query.status === 'pending') {
      where.expiresAt = { gt: now };
    }
    if (query.status === 'expired') {
      where.expiresAt = { lte: now };
    }

    const search = query.q?.trim();
    if (search !== undefined && search.length > 0) {
      where.email = { contains: search, mode: 'insensitive' };
    }

    const [rows, total] = await Promise.all([
      this.prisma.staffInvite.findMany({
        where,
        select: INVITE_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.staffInvite.count({ where }),
    ]);

    return { data: rows.map((row) => toStaffInvite(row, now)), meta: { page, pageSize, total } };
  }

  async cancel(id: string, actor: SessionUser): Promise<void> {
    const now = new Date();
    const cancelled = await this.prisma.staffInvite.updateMany({
      where: { id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });

    if (cancelled.count > 0) {
      this.logger.log(`Staff invite cancelled inviteId=${id} by=${actor.id}`);
      return;
    }

    const row = await this.prisma.staffInvite.findUnique({
      where: { id },
      select: { acceptedAt: true },
    });
    if (row === null) {
      throw new NotFoundException(INVITE_NOT_FOUND_MESSAGE);
    }
    if (row.acceptedAt !== null) {
      throw new ConflictException(INVITE_ACCEPTED_MESSAGE);
    }
    // Already cancelled: cancelling again is a quiet success.
  }

  async check(token: string): Promise<PublicStaffInviteResponseDto> {
    const now = new Date();
    const invite = await this.findUsable(token, now);
    return {
      email: invite.email,
      role: invite.role as StaffRole,
      expiresAt: invite.expiresAt.toISOString(),
      expired: inviteStatus(invite, now) === 'expired',
    };
  }

  async accept(token: string, dto: AcceptStaffInviteDto): Promise<AcceptStaffInviteResponseDto> {
    const now = new Date();
    const tokenHash = hashInviteToken(token);
    // Hash before the transaction so no database lock is held while it runs.
    const passwordHash = await this.authService.hashPassword(dto.password);

    const result = await this.runAcceptTransaction({
      tokenHash,
      name: dto.name,
      passwordHash,
      now,
    });

    this.logger.log(`Staff invite accepted inviteId=${result.inviteId} userId=${result.userId}`);

    return { email: result.email, role: result.role as StaffRole };
  }

  /**
   * A write conflict (two accepts at the same instant) is retried once; the
   * retry then sees the claimed invite and answers `404` like any lost race.
   */
  private async runAcceptTransaction(input: AcceptTransactionInput): Promise<AcceptResult> {
    let lastError: unknown;
    for (let attempt = 0; attempt < MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            const invite = await this.claimInvite(tx, input.tokenHash, input.now);
            const userId = await this.createAcceptedUser(tx, invite, input);
            return { email: invite.email, role: invite.role, inviteId: invite.id, userId };
          },
          { timeout: 10_000 },
        );
      } catch (error) {
        lastError = error;
        if (!isRetryableTransactionError(error)) {
          throw error;
        }
      }
    }
    throw lastError;
  }

  /** Conditional claim: of two simultaneous accepts exactly one updates a row. */
  private async claimInvite(
    tx: Prisma.TransactionClient,
    tokenHash: string,
    now: Date,
  ): Promise<{ id: string; email: string; role: UserRole }> {
    const invite = await tx.staffInvite.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
      },
    });
    if (invite === null || invite.acceptedAt !== null || invite.revokedAt !== null) {
      throw new NotFoundException(INVITE_INVALID_MESSAGE);
    }
    if (invite.expiresAt.getTime() <= now.getTime()) {
      throw new ConflictException(INVITE_EXPIRED_MESSAGE);
    }

    const claimed = await tx.staffInvite.updateMany({
      where: { id: invite.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data: { acceptedAt: now },
    });
    if (claimed.count === 0) {
      throw new NotFoundException(INVITE_INVALID_MESSAGE);
    }
    return invite;
  }

  /** The user row and its Better Auth `credential` account, created together. */
  private async createAcceptedUser(
    tx: Prisma.TransactionClient,
    invite: { id: string; email: string; role: UserRole },
    input: { name: string; passwordHash: string },
  ): Promise<string> {
    const userId = randomUUID();
    try {
      await tx.user.create({
        data: {
          id: userId,
          name: input.name,
          email: invite.email,
          role: invite.role,
          emailVerified: true,
          isActive: true,
        },
      });
    } catch (error) {
      if (isUniqueClash(error)) {
        throw new ConflictException(ACCOUNT_EXISTS_MESSAGE);
      }
      throw error;
    }

    await tx.account.create({
      data: {
        id: randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: input.passwordHash,
      },
    });
    await tx.staffInvite.update({ where: { id: invite.id }, data: { acceptedUserId: userId } });
    return userId;
  }

  private async findUsable(token: string, now: Date): Promise<InviteRecordRow> {
    const invite = await this.prisma.staffInvite.findUnique({
      where: { tokenHash: hashInviteToken(token) },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
      },
    });
    if (invite === null) {
      throw new NotFoundException(INVITE_INVALID_MESSAGE);
    }

    const status = inviteStatus(invite, now);
    if (status === 'accepted' || status === 'revoked') {
      throw new NotFoundException(INVITE_INVALID_MESSAGE);
    }
    return invite;
  }
}
