import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { SessionUser } from '../auth/auth.types.js';
import { AppConfigService } from '../config/app-config.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { QuotationShareLinkDto } from './dto/quotation-share-link.dto.js';
import { quotationShareUrl } from './public-quote.logic.js';
import { quotationScopeWhere } from './quotation-queries.js';
import { QUOTATION_NOT_FOUND_MESSAGE } from './quotations.logic.js';

/** 32 random bytes: far too many possible links to guess (AC-2). */
const SHARE_TOKEN_BYTES = 32;

/**
 * M4-06: create or replace a quotation's public link. Writing a new token is
 * the only revoke (Q3 A): the old token no longer matches any row.
 */
@Injectable()
export class QuotationShareService {
  private readonly logger = new Logger(QuotationShareService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async createLink(id: string, actor: SessionUser): Promise<QuotationShareLinkDto> {
    const quotation = await this.prisma.quotation.findFirst({
      where: { id, deletedAt: null, ...quotationScopeWhere(actor) },
      select: { number: true },
    });
    if (quotation === null) {
      throw new NotFoundException(QUOTATION_NOT_FOUND_MESSAGE);
    }

    const token = randomBytes(SHARE_TOKEN_BYTES).toString('base64url');
    // One plain update: two calls at once both succeed and the last token wins.
    await this.prisma.quotation.update({ where: { id }, data: { shareToken: token } });

    this.logger.log(
      `Quotation share link created quotationId=${id} number=${quotation.number} by=${actor.id}`,
    );
    return { shareUrl: quotationShareUrl(this.config.webUrl, token) };
  }
}
