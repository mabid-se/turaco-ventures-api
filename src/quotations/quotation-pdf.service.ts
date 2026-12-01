import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import { renderQuotationPdf } from '../pdf/quotation.template.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { buildQuotationPdfView, quotationPdfFileName } from './quotation-pdf.logic.js';
import { quotationScopeWhere } from './quotation-queries.js';
import { toDateOnly } from './quotation.mapper.js';
import { QUOTATION_NOT_FOUND_MESSAGE, shownStatus } from './quotations.logic.js';

export type QuotationPdfFile = { fileName: string; content: Buffer };

/**
 * M4-05: a fresh PDF of the saved quotation on every request (nothing stored).
 * Only customer-facing columns are read, so cost data never enters the PDF.
 */
@Injectable()
export class QuotationPdfService {
  private readonly logger = new Logger(QuotationPdfService.name);

  constructor(private readonly prisma: PrismaService) {}

  async download(id: string, actor: SessionUser): Promise<QuotationPdfFile> {
    const row = await this.prisma.quotation.findFirst({
      where: { id, deletedAt: null, ...quotationScopeWhere(actor) },
      select: {
        number: true,
        status: true,
        type: true,
        validUntil: true,
        travelStartDate: true,
        subtotal: true,
        discount: true,
        total: true,
        notes: true,
        sentAt: true,
        lead: { select: { name: true } },
        items: {
          orderBy: { position: 'asc' },
          select: { description: true, quantity: true, unitPrice: true, lineTotal: true },
        },
      },
    });
    if (row === null) {
      throw new NotFoundException(QUOTATION_NOT_FOUND_MESSAGE);
    }

    const validUntil = toDateOnly(row.validUntil);
    const view = buildQuotationPdfView({
      ...row,
      status: shownStatus(row.status, validUntil, toPakistanDateOnly(new Date())),
      issuedAt: row.sentAt ?? new Date(),
      validUntil,
      travelStartDate: row.travelStartDate === null ? null : toDateOnly(row.travelStartDate),
      customerName: row.lead.name,
    });
    const content = await renderQuotationPdf(view);

    this.logger.log(
      `Quotation PDF downloaded quotationId=${id} number=${row.number} by=${actor.id}`,
    );
    return { fileName: quotationPdfFileName(row.number), content };
  }
}
