import { Injectable, NotFoundException } from '@nestjs/common';
import { toPakistanDateOnly } from '../../common/listing/public-listing.logic.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  buildPublicQuote,
  isShareToken,
  QUOTE_NOT_FOUND_MESSAGE,
} from '../../quotations/public-quote.logic.js';
import { toDateOnly } from '../../quotations/quotation.mapper.js';
import type { PublicQuoteDto } from './dto/public-quote-response.dto.js';

/**
 * M4-06: the quote behind a share link. Read only; only customer-facing
 * columns are selected. Every miss gives the same `404` (AC-7).
 */
@Injectable()
export class PublicQuotesService {
  constructor(private readonly prisma: PrismaService) {}

  async findByToken(token: string): Promise<PublicQuoteDto> {
    const row = isShareToken(token)
      ? await this.prisma.quotation.findFirst({
          where: { shareToken: token, deletedAt: null },
          select: {
            number: true,
            status: true,
            type: true,
            validUntil: true,
            travelStartDate: true,
            sentAt: true,
            subtotal: true,
            discount: true,
            total: true,
            notes: true,
            lead: { select: { name: true } },
            items: {
              orderBy: { position: 'asc' },
              select: { description: true, quantity: true, unitPrice: true, lineTotal: true },
            },
          },
        })
      : null;
    if (row === null) {
      throw new NotFoundException(QUOTE_NOT_FOUND_MESSAGE);
    }

    const { lead, validUntil, travelStartDate, ...rest } = row;
    return buildPublicQuote(
      {
        ...rest,
        customerName: lead.name,
        validUntil: toDateOnly(validUntil),
        travelStartDate: travelStartDate === null ? null : toDateOnly(travelStartDate),
      },
      toPakistanDateOnly(new Date()),
    );
  }
}
