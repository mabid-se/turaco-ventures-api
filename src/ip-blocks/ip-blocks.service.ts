import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { SessionUser } from '../auth/auth.types.js';
import { resolvePage } from '../common/http/page-query.dto.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateIpBlockDto,
  IpBlockDto,
  IpBlockListDto,
  ListIpBlocksQueryDto,
} from './dto/ip-block.dto.js';
import {
  activeBlockWhere,
  BLOCK_SELECT,
  endedBlockWhere,
  ipBlockAuditDraft,
  toIpBlockDto,
} from './ip-block.mapper.js';
import {
  ALREADY_BLOCKED_MESSAGE,
  ALREADY_ENDED_MESSAGE,
  AUTO_BLOCK_REASON,
  autoBlockEnd,
  BLOCK_NOT_FOUND_MESSAGE,
  blockStatus,
  CANNOT_BLOCK_MESSAGE,
  checkManualBlock,
  isPrivateAddress,
} from './ip-blocks.logic.js';

type ActiveBlock = { id: string; endsAt: Date | null; endedAt: Date | null };

/** How often the in-memory list is read again from the database. */
const REFRESH_MS = 60_000;

/**
 * M7-09 IP blocks. The blocks in force are kept in memory, so the check on
 * every request is a lookup, never a database query; changes made here update
 * it at once, and it is read again from the database every minute.
 */
@Injectable()
export class IpBlocksService implements OnModuleInit {
  private readonly logger = new Logger('IpBlocks');
  private active = new Map<string, ActiveBlock>();
  private loadedAt = 0;
  private refreshing = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.reload();
  }

  /** AC-3: the block in force for this address, if any. Never waits for the database. */
  findActive(ip: string | undefined): { id: string } | null {
    if (Date.now() - this.loadedAt > REFRESH_MS) {
      void this.reload();
    }
    const block = ip === undefined ? undefined : this.active.get(ip);
    if (block === undefined || blockStatus(block, new Date()) !== 'active') {
      return null;
    }
    return block;
  }

  /** AC-8: one more request stopped. Runs after the answer; a failure only loses the count. */
  countStopped(id: string): void {
    this.prisma.ipBlock
      .update({ where: { id }, data: { stoppedCount: { increment: 1 } } })
      .catch(() => undefined);
  }

  /** AC-2: one automatic block per address, even when refusals arrive at the same moment. */
  async blockAutomatically(ip: string, refusals: number): Promise<void> {
    const now = new Date();
    const created = await this.prisma.$transaction(async (tx) => {
      if (await this.isBlocked(tx, ip, now)) {
        return null;
      }
      return tx.ipBlock.create({
        data: {
          ip,
          kind: 'automatic',
          reason: AUTO_BLOCK_REASON,
          startsAt: now,
          endsAt: autoBlockEnd(now),
        },
      });
    });
    if (created !== null) {
      this.active.set(ip, created);
      this.logger.warn(
        `IP ${ip} blocked automatically after ${refusals} refused requests, until ${created.endsAt?.toISOString()}`,
      );
    }
  }

  /** AC-5, AC-9. */
  async create(dto: CreateIpBlockDto, actor: SessionUser): Promise<IpBlockDto> {
    const now = new Date();
    const issues = checkManualBlock({ endsAt: dto.endsAt, now });
    if (issues.length > 0) {
      throw new BadRequestException({ message: 'Validation failed', errors: issues });
    }
    if (isPrivateAddress(dto.ip)) {
      throw new ConflictException(CANNOT_BLOCK_MESSAGE);
    }
    const row = await this.prisma.$transaction(async (tx) => {
      if (await this.isBlocked(tx, dto.ip, now)) {
        throw new ConflictException(ALREADY_BLOCKED_MESSAGE);
      }
      const created = await tx.ipBlock.create({
        data: {
          ip: dto.ip,
          kind: 'manual',
          reason: dto.reason,
          startsAt: now,
          endsAt: dto.endsAt === undefined ? null : new Date(dto.endsAt),
          createdById: actor.id,
        },
        select: BLOCK_SELECT,
      });
      await this.audit.record(tx, ipBlockAuditDraft('created', actor.id, created));
      return created;
    });
    this.active.set(row.ip, row);
    return toIpBlockDto(row, now);
  }

  /** AC-6, AC-9: ends the block at once; it stays in the list. */
  async end(id: string, actor: SessionUser): Promise<void> {
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const block = await tx.ipBlock.findUnique({ where: { id } });
      if (block === null) {
        throw new NotFoundException(BLOCK_NOT_FOUND_MESSAGE);
      }
      const ended = await tx.ipBlock.updateMany({
        where: { id, ...activeBlockWhere(now) },
        data: { endedAt: now, endedById: actor.id },
      });
      if (ended.count === 0) {
        throw new ConflictException(ALREADY_ENDED_MESSAGE);
      }
      const after = { ...block, endedAt: now };
      await this.audit.record(tx, ipBlockAuditDraft('ended', actor.id, after));
      return after;
    });
    if (this.active.get(row.ip)?.id === row.id) {
      this.active.delete(row.ip);
    }
  }

  /** AC-8: newest first. */
  async list(query: ListIpBlocksQueryDto): Promise<IpBlockListDto> {
    const now = new Date();
    const { page, pageSize, skip, take } = resolvePage(query);
    const where: Prisma.IpBlockWhereInput = {
      AND: [
        query.status === 'active' ? activeBlockWhere(now) : {},
        query.status === 'ended' ? endedBlockWhere(now) : {},
        query.kind === undefined ? {} : { kind: query.kind },
        query.ip === undefined ? {} : { ip: query.ip },
      ],
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.ipBlock.count({ where }),
      this.prisma.ipBlock.findMany({
        where,
        select: BLOCK_SELECT,
        orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { data: rows.map((row) => toIpBlockDto(row, now)), meta: { page, pageSize, total } };
  }

  /**
   * Holds a per-address lock until the transaction ends, so two requests can
   * never both find "not blocked" and create two blocks.
   */
  private async isBlocked(tx: Prisma.TransactionClient, ip: string, now: Date): Promise<boolean> {
    await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${ip}))`;
    const found = await tx.ipBlock.count({ where: { ip, ...activeBlockWhere(now) } });
    return found > 0;
  }

  private async reload(): Promise<void> {
    if (this.refreshing) {
      return;
    }
    this.refreshing = true;
    try {
      const rows = await this.prisma.ipBlock.findMany({
        where: activeBlockWhere(new Date()),
        select: { id: true, ip: true, endsAt: true, endedAt: true },
      });
      this.active = new Map(rows.map((row) => [row.ip, row]));
    } catch {
      // Keep the list we have; the next refresh tries again.
      this.logger.warn('IP blocks could not be read; the last known list stays in use');
    } finally {
      this.loadedAt = Date.now();
      this.refreshing = false;
    }
  }
}
