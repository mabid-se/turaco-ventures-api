import { Injectable, NotFoundException } from '@nestjs/common';
import { resolvePage, type PageQueryDto } from '../common/http/page-query.dto.js';
import { AppConfigService } from '../config/app-config.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { MyQuoteDto, MyQuoteListDto } from './dto/my-quote.dto.js';
import { QUOTE_NOT_FOUND_MESSAGE } from './public-quote.logic.js';
import { PUBLIC_QUOTE_SELECT, toPublicQuote } from './public-quote.select.js';
import { myQuotesWhere } from './quotation-queries.js';

/**
 * M5-01: the customer's own quotations. Every query is filtered by the session
 * user's id (`myQuotesWhere`), and only customer-facing columns are read.
 */
@Injectable()
export class MeQuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async list(customerId: string, query: PageQueryDto): Promise<MyQuoteListDto> {
    const { page, pageSize, skip, take } = resolvePage(query);
    const where = myQuotesWhere(customerId);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.quotation.count({ where }),
      this.prisma.quotation.findMany({
        where,
        select: { id: true, ...PUBLIC_QUOTE_SELECT },
        orderBy: [{ sentAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
        skip,
        take,
      }),
    ]);
    const now = new Date();
    const data = rows.map((row) => {
      const quote = toPublicQuote(row, this.config.webUrl, now);
      return {
        id: row.id,
        number: quote.number,
        status: quote.status,
        type: quote.type,
        issuedOn: quote.issuedOn,
        travelStartDate: quote.travelStartDate,
        validUntil: quote.validUntil,
        total: quote.total,
      };
    });
    return { data, meta: { page, pageSize, total } };
  }

  async findOne(customerId: string, id: string): Promise<MyQuoteDto> {
    const row = await this.prisma.quotation.findFirst({
      where: myQuotesWhere(customerId, id),
      select: { id: true, ...PUBLIC_QUOTE_SELECT },
    });
    if (row === null) {
      throw new NotFoundException(QUOTE_NOT_FOUND_MESSAGE);
    }
    return { id: row.id, ...toPublicQuote(row, this.config.webUrl) };
  }
}
