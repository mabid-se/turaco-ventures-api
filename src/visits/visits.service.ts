import { BadRequestException, Injectable } from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import type { IncomingHttpHeaders } from 'node:http';
import { checkAuditRange } from '../audit/audit.logic.js';
import { AuthService } from '../auth/auth.service.js';
import { resolvePage } from '../common/http/page-query.dto.js';
import { pakistanDayEnd, pakistanDayStart } from '../expenses/expenses.logic.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ReportVisitDto } from './dto/report-visit.dto.js';
import type { ListVisitsQueryDto, VisitDto, VisitListDto } from './dto/visit-list.dto.js';
import { GeoIpService } from './geoip.service.js';
import { visitData, type VisitorKind } from './visits.logic.js';

/** Who sent the report, as the API read it (never from the body). */
export type VisitSender = {
  ip: string | undefined;
  userAgent: string | undefined;
  headers: IncomingHttpHeaders;
};

const VISIT_SELECT = {
  id: true,
  startedAt: true,
  ip: true,
  countryCode: true,
  country: true,
  province: true,
  city: true,
  latitude: true,
  longitude: true,
  path: true,
  referrer: true,
  utmSource: true,
  utmMedium: true,
  utmCampaign: true,
  isBot: true,
  user: { select: { id: true, name: true, email: true, image: true } },
} as const satisfies Prisma.VisitSelect;

type VisitRow = Prisma.VisitGetPayload<{ select: typeof VISIT_SELECT }>;

const anyCase = (value: string) => ({ equals: value, mode: 'insensitive' as const });

function startedAtWhere(query: ListVisitsQueryDto): Prisma.VisitWhereInput {
  if (query.from === undefined && query.to === undefined) {
    return {};
  }
  return {
    startedAt: {
      ...(query.from === undefined ? {} : { gte: pakistanDayStart(query.from) }),
      ...(query.to === undefined ? {} : { lt: pakistanDayEnd(query.to) }),
    },
  };
}

function visitorWhere(visitor: VisitorKind | undefined): Prisma.VisitWhereInput {
  if (visitor === 'guest') {
    return { userId: null };
  }
  return visitor === 'registered' ? { userId: { not: null } } : {};
}

function placeWhere(query: ListVisitsQueryDto): Prisma.VisitWhereInput {
  return {
    ...(query.country === undefined
      ? {}
      : { OR: [{ countryCode: anyCase(query.country) }, { country: anyCase(query.country) }] }),
    ...(query.city === undefined ? {} : { city: anyCase(query.city) }),
  };
}

function personWhere(q: string | undefined): Prisma.VisitWhereInput {
  if (q === undefined) {
    return {};
  }
  const contains = { contains: q, mode: 'insensitive' as const };
  return { user: { is: { OR: [{ name: contains }, { email: contains }] } } };
}

function toVisitDto(row: VisitRow): VisitDto {
  const { countryCode, country, province, city, latitude, longitude, startedAt, ...rest } = row;
  return {
    ...rest,
    startedAt: startedAt.toISOString(),
    location:
      countryCode === null ? null : { countryCode, country, province, city, latitude, longitude },
  };
}

/** M7-08 visitor log: saved once per visit, kept permanently, never edited. */
@Injectable()
export class VisitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly geoip: GeoIpService,
  ) {}

  /** AC-1 to AC-5. A repeated visit id is skipped by the database (AC-4). */
  async report(dto: ReportVisitDto, sender: VisitSender): Promise<void> {
    const data = visitData(dto, {
      ip: sender.ip,
      userAgent: sender.userAgent,
      location: this.geoip.lookup(sender.ip),
      userId: await this.signedInUserId(sender.headers),
    });
    await this.prisma.visit.createMany({ data: [data], skipDuplicates: true });
  }

  /** AC-6, AC-7: newest first; bots only when asked for. */
  async list(query: ListVisitsQueryDto): Promise<VisitListDto> {
    const issues = checkAuditRange(query.from, query.to);
    if (issues.length > 0) {
      throw new BadRequestException({ message: 'Validation failed', errors: issues });
    }
    const { page, pageSize, skip, take } = resolvePage(query);
    const where: Prisma.VisitWhereInput = {
      ...(query.includeBots === true ? {} : { isBot: false }),
      ...startedAtWhere(query),
      ...visitorWhere(query.visitor),
      ...placeWhere(query),
      ...personWhere(query.q),
      ...(query.campaign === undefined ? {} : { utmCampaign: anyCase(query.campaign) }),
      ...(query.ip === undefined ? {} : { ip: query.ip }),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.visit.count({ where }),
      this.prisma.visit.findMany({
        where,
        select: VISIT_SELECT,
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
    ]);
    return { data: rows.map(toVisitDto), meta: { page, pageSize, total } };
  }

  /** AC-2: any active signed-in user, read from the session cookie. */
  private async signedInUserId(headers: IncomingHttpHeaders): Promise<string | null> {
    const session = await this.auth.auth.api.getSession({ headers: fromNodeHeaders(headers) });
    if (session === null || session.user.isActive === false) {
      return null;
    }
    return session.user.id;
  }
}
