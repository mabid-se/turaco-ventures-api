import type { AuditDraft } from '../audit/audit.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { IpBlockDto } from './dto/ip-block.dto.js';
import { blockStatus } from './ip-blocks.logic.js';

const PERSON = { select: { id: true, name: true } } as const;

export const BLOCK_SELECT = {
  id: true,
  ip: true,
  kind: true,
  reason: true,
  startsAt: true,
  endsAt: true,
  endedAt: true,
  stoppedCount: true,
  createdBy: PERSON,
  endedBy: PERSON,
} as const satisfies Prisma.IpBlockSelect;

export type BlockRow = Prisma.IpBlockGetPayload<{ select: typeof BLOCK_SELECT }>;

/** Blocks still in force at `now`: not ended and not past their end time. */
export function activeBlockWhere(now: Date): Prisma.IpBlockWhereInput {
  return { endedAt: null, OR: [{ endsAt: null }, { endsAt: { gt: now } }] };
}

/** The opposite of `activeBlockWhere`. */
export function endedBlockWhere(now: Date): Prisma.IpBlockWhereInput {
  return { OR: [{ endedAt: { not: null } }, { endsAt: { lte: now } }] };
}

export function toIpBlockDto(row: BlockRow, now: Date): IpBlockDto {
  return {
    id: row.id,
    ip: row.ip,
    kind: row.kind,
    status: blockStatus(row, now),
    reason: row.reason,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt?.toISOString() ?? null,
    endedAt: row.endedAt?.toISOString() ?? null,
    createdBy: row.createdBy,
    endedBy: row.endedBy,
    stoppedCount: row.stoppedCount,
  };
}

/** AC-9: the audit entry for a manual block or its end. The reason is free text, shown as "changed". */
export function ipBlockAuditDraft(
  action: 'created' | 'ended',
  actorId: string,
  row: { id: string; ip: string; reason: string; endsAt: Date | null; endedAt: Date | null },
): AuditDraft {
  const subject = `IP block ${row.ip}`;
  if (action === 'created') {
    return {
      entity: 'ip_block',
      entityId: row.id,
      actorId,
      action,
      subject,
      before: null,
      after: { ip: row.ip, reason: row.reason, endsAt: row.endsAt?.toISOString() ?? null },
      masked: ['reason'],
    };
  }
  return {
    entity: 'ip_block',
    entityId: row.id,
    actorId,
    action,
    subject,
    before: { endedAt: null },
    after: { endedAt: row.endedAt?.toISOString() ?? null },
  };
}
