import { Injectable, NotFoundException } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { isShareToken, QUOTE_NOT_FOUND_MESSAGE } from '../../quotations/public-quote.logic.js';
import { PUBLIC_QUOTE_SELECT, toPublicQuote } from '../../quotations/public-quote.select.js';
import type { PublicQuoteDto } from './dto/public-quote-response.dto.js';

/**
 * M4-06: the quote behind a share link. Read only; only customer-facing
 * columns are selected. Every miss gives the same `404` (AC-7).
 */
@Injectable()
export class PublicQuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async findByToken(token: string): Promise<PublicQuoteDto> {
    const row = isShareToken(token)
      ? await this.prisma.quotation.findFirst({
          where: { shareToken: token, deletedAt: null },
          select: PUBLIC_QUOTE_SELECT,
        })
      : null;
    if (row === null) {
      throw new NotFoundException(QUOTE_NOT_FOUND_MESSAGE);
    }
    return toPublicQuote(row, this.config.webUrl);
  }
}
