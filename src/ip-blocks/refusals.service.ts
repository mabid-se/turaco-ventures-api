import { BadRequestException, Injectable } from '@nestjs/common';
import { checkAuditRange } from '../audit/audit.logic.js';
import { resolvePage } from '../common/http/page-query.dto.js';
import { pakistanDayEnd, pakistanDayStart } from '../expenses/expenses.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { GeoIpService } from '../visits/geoip.service.js';
import { NO_LOCATION } from '../visits/visits.logic.js';
import type {
  ListRefusedRequestsQueryDto,
  RefusedRequestDto,
  RefusedRequestListDto,
} from './dto/refused-request.dto.js';
import { IpBlocksService } from './ip-blocks.service.js';
import {
  recentRefusalsSince,
  shouldAutoBlock,
  type RefusalReasonValue,
} from './ip-blocks.logic.js';

export type Refusal = {
  ip: string | undefined;
  method: string;
  /** Already without the query string. */
  path: string;
  reason: RefusalReasonValue;
};

type RefusalRow = Prisma.RefusedRequestGetPayload<object>;

function createdAtWhere(query: ListRefusedRequestsQueryDto): Prisma.RefusedRequestWhereInput {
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

function toRefusedRequestDto(row: RefusalRow): RefusedRequestDto {
  const { countryCode, country, province, city, latitude, longitude, createdAt, ...rest } = row;
  return {
    id: rest.id,
    createdAt: createdAt.toISOString(),
    ip: rest.ip,
    location:
      countryCode === null ? null : { countryCode, country, province, city, latitude, longitude },
    method: rest.method,
    path: rest.path,
    reason: rest.reason,
  };
}

/** M7-09: every refused request, kept permanently, and the automatic block it may lead to. */
@Injectable()
export class RefusalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geoip: GeoIpService,
    private readonly ipBlocks: IpBlocksService,
  ) {}

  /** AC-1, AC-2. Runs after the refused answer was sent. */
  async record(refusal: Refusal): Promise<void> {
    const location = this.geoip.lookup(refusal.ip) ?? NO_LOCATION;
    await this.prisma.refusedRequest.create({
      data: { ...refusal, ip: refusal.ip ?? null, ...location },
    });
    if (refusal.ip === undefined) {
      return;
    }
    const recentRefusals = await this.prisma.refusedRequest.count({
      where: { ip: refusal.ip, createdAt: { gte: recentRefusalsSince(new Date()) } },
    });
    if (shouldAutoBlock({ ip: refusal.ip, recentRefusals })) {
      await this.ipBlocks.blockAutomatically(refusal.ip, recentRefusals);
    }
  }

  /** AC-7: newest first. */
  async list(query: ListRefusedRequestsQueryDto): Promise<RefusedRequestListDto> {
    const issues = checkAuditRange(query.from, query.to);
    if (issues.length > 0) {
      throw new BadRequestException({ message: 'Validation failed', errors: issues });
    }
    const { page, pageSize, skip, take } = resolvePage(query);
    const where: Prisma.RefusedRequestWhereInput = {
      ...createdAtWhere(query),
      ...(query.ip === undefined ? {} : { ip: query.ip }),
      ...(query.reason === undefined ? {} : { reason: query.reason }),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.refusedRequest.count({ where }),
      this.prisma.refusedRequest.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { data: rows.map(toRefusedRequestDto), meta: { page, pageSize, total } };
  }
}
