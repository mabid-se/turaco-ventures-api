import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ACCOUNT_DOES_NOT_MATCH_MESSAGE,
  CUSTOMER_NOT_FOUND_MESSAGE,
  LEAD_LINKED_ELSEWHERE_MESSAGE,
  decideLeadLink,
  linkedNoteText,
  matchedOn,
  sortAccountMatches,
} from './account-match.logic.js';
import type { LeadAccountMatchListDto } from './dto/lead-account.dto.js';
import type { LeadDetailResponseDto } from './dto/lead-detail-response.dto.js';
import { leadScopeWhere } from './lead-filters.js';
import { historyNoteRows, readLeadDetail } from './lead-writes.js';
import { LEAD_NOT_FOUND_MESSAGE, leadScope } from './leads.logic.js';

const CONTACT_SELECT = { id: true, phone: true, email: true, userId: true } as const;
const ACCOUNT_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  image: true,
  createdAt: true,
} as const;
/** Enough rows to rank before keeping the best 10. */
const CANDIDATE_LIMIT = 50;

type Client = Prisma.TransactionClient | PrismaService;

/** M5-06: find the customer account behind a lead and link the lead to it. */
@Injectable()
export class LeadAccountsService {
  private readonly logger = new Logger(LeadAccountsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findMatches(id: string, actor: SessionUser): Promise<LeadAccountMatchListDto> {
    const lead = await this.findLead(this.prisma, id, actor);
    const or: Prisma.UserWhereInput[] = [{ phone: lead.phone }];
    if (lead.email !== null) {
      or.push({ email: { equals: lead.email.trim(), mode: 'insensitive' } });
    }
    const users = await this.prisma.user.findMany({
      where: { role: 'customer', isActive: true, OR: or },
      select: ACCOUNT_SELECT,
      take: CANDIDATE_LIMIT,
    });
    const rows = sortAccountMatches(
      users.map((user) => ({ ...user, matchedOn: matchedOn(lead, user) })),
    );
    return { data: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) };
  }

  async link(id: string, userId: string, actor: SessionUser): Promise<LeadDetailResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const lead = await this.findLead(tx, id, actor);
      const user = await tx.user.findFirst({
        where: { id: userId, role: 'customer', isActive: true },
        select: { id: true, name: true, phone: true, email: true },
      });
      if (user === null) {
        throw new NotFoundException(CUSTOMER_NOT_FOUND_MESSAGE);
      }
      if (matchedOn(lead, user).length === 0) {
        throw new UnprocessableEntityException(ACCOUNT_DOES_NOT_MATCH_MESSAGE);
      }

      const decision = decideLeadLink(lead.userId, user.id);
      if (decision === 'conflict') {
        throw new ConflictException(LEAD_LINKED_ELSEWHERE_MESSAGE);
      }
      if (decision === 'link') {
        // `userId: null` in the condition: a link made at the same moment wins once.
        const { count } = await tx.lead.updateMany({
          where: { id, userId: null },
          data: { userId: user.id },
        });
        if (count === 0) {
          throw new ConflictException(LEAD_LINKED_ELSEWHERE_MESSAGE);
        }
        await tx.quotation.updateMany({
          where: { leadId: id, deletedAt: null },
          data: { userId: user.id },
        });
        await tx.leadNote.createMany({
          data: historyNoteRows(id, actor.id, [linkedNoteText(user.name)]),
        });
        this.logger.log(`Lead linked leadId=${id} userId=${user.id} by=${actor.id}`);
      }
      return readLeadDetail(tx, id);
    });
  }

  private async findLead(client: Client, id: string, actor: SessionUser) {
    const lead = await client.lead.findFirst({
      where: { id, deletedAt: null, ...leadScopeWhere(leadScope(actor)) },
      select: CONTACT_SELECT,
    });
    if (lead === null) {
      throw new NotFoundException(LEAD_NOT_FOUND_MESSAGE);
    }
    return lead;
  }
}
