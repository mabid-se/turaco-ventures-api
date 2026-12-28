import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import { AppConfigService } from '../config/app-config.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { renderQuotationPdf } from '../pdf/quotation.template.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { QUOTE_NOT_FOUND_MESSAGE } from './public-quote.logic.js';
import { buildQuotationPdfView, quotationPdfFileName } from './quotation-pdf.logic.js';
import {
  PHOTO_ITEM_SELECT,
  PHOTO_LEAD_SELECT,
  QuotationPhotoService,
} from './quotation-photo.service.js';
import { PLAN_SELECT } from './quotation-plan.js';
import { myQuotesWhere, quotationScopeWhere } from './quotation-queries.js';
import { toDateOnly } from './quotation.mapper.js';
import { QUOTATION_NOT_FOUND_MESSAGE, shownStatus } from './quotations.logic.js';

export type QuotationPdfFile = { fileName: string; content: Buffer };

/**
 * M4-05: a fresh PDF of the saved quotation on every request (nothing stored).
 * Only customer-facing columns are read, so cost data and service prices never
 * enter the PDF.
 */
@Injectable()
export class QuotationPdfService {
  private readonly logger = new Logger(QuotationPdfService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly photos: QuotationPhotoService,
  ) {}

  async download(id: string, actor: SessionUser): Promise<QuotationPdfFile> {
    return this.render({ id, deletedAt: null, ...quotationScopeWhere(actor) }, actor.id);
  }

  /** M5-01: a customer's own quotation, never a draft or archived one. */
  async downloadForCustomer(id: string, customerId: string): Promise<QuotationPdfFile> {
    return this.render(myQuotesWhere(customerId, id), customerId, QUOTE_NOT_FOUND_MESSAGE);
  }

  private async render(
    where: Prisma.QuotationWhereInput,
    by: string,
    notFoundMessage = QUOTATION_NOT_FOUND_MESSAGE,
  ): Promise<QuotationPdfFile> {
    const row = await this.prisma.quotation.findFirst({
      where,
      select: {
        id: true,
        number: true,
        status: true,
        validUntil: true,
        travelStartDate: true,
        total: true,
        notes: true,
        sentAt: true,
        ...PLAN_SELECT,
        lead: { select: { name: true, ...PHOTO_LEAD_SELECT } },
        items: {
          orderBy: { position: 'asc' },
          select: { description: true, ...PHOTO_ITEM_SELECT },
        },
      },
    });
    if (row === null) {
      throw new NotFoundException(notFoundMessage);
    }

    const validUntil = toDateOnly(row.validUntil);
    const view = buildQuotationPdfView(
      {
        ...row,
        status: shownStatus(row.status, validUntil, toPakistanDateOnly(new Date())),
        issuedAt: row.sentAt ?? new Date(),
        validUntil,
        travelStartDate: row.travelStartDate === null ? null : toDateOnly(row.travelStartDate),
        customerName: row.lead.name,
      },
      this.config.webUrl,
    );
    const content = await renderQuotationPdf(view, await this.photos.load(row));

    this.logger.log(`Quotation PDF downloaded quotationId=${row.id} number=${row.number} by=${by}`);
    return { fileName: quotationPdfFileName(row.number), content };
  }
}
