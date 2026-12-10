import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { renderReceiptPdf } from '../pdf/receipt.template.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { WhatsappLang } from '../quotations/whatsapp-text.logic.js';
import type { PaymentWhatsappTextDto } from './dto/payment-whatsapp-text.dto.js';
import { customerRunScope, runScope } from './payment-scope.js';
import { PAYMENT_NOT_FOUND_MESSAGE } from './payments.logic.js';
import { buildReceiptWhatsappText } from './receipt-whatsapp.logic.js';
import {
  buildReceiptPdfView,
  paidUpTo,
  receiptFileName,
  type ReceiptSource,
} from './receipt.logic.js';

export type ReceiptPdfFile = { fileName: string; content: Buffer };

/**
 * Only what a receipt prints, plus the run's live payments for "paid so far".
 * The payment note and the lead's contact details are never selected (AC-7).
 */
const RECEIPT_SELECT = {
  id: true,
  receiptNumber: true,
  amount: true,
  method: true,
  paidAt: true,
  reference: true,
  tripRun: {
    select: {
      title: true,
      startDate: true,
      endDate: true,
      customerName: true,
      quotation: { select: { total: true } },
      payments: {
        where: { deletedAt: null },
        select: { receiptNumber: true, paidAt: true, amount: true },
      },
    },
  },
} satisfies Prisma.PaymentSelect;

type ReceiptRecord = Prisma.PaymentGetPayload<{ select: typeof RECEIPT_SELECT }>;

/** `@db.Date` columns come back as midnight UTC; keep the calendar day only. */
function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function toSource(row: ReceiptRecord): ReceiptSource {
  const run = row.tripRun;
  return {
    receiptNumber: row.receiptNumber,
    amount: row.amount,
    method: row.method,
    paidAt: row.paidAt,
    reference: row.reference,
    customerName: run.customerName,
    tripTitle: run.title,
    startDate: dateOnly(run.startDate),
    endDate: dateOnly(run.endDate),
    expected: run.quotation?.total ?? null,
    paidSoFar: paidUpTo(row, run.payments),
  };
}

/**
 * M6-04: the receipt PDF and WhatsApp text of a saved payment, made fresh on
 * each request from the saved rows. Read only; nothing is written or stored.
 */
@Injectable()
export class PaymentReceiptService {
  private readonly logger = new Logger(PaymentReceiptService.name);

  constructor(private readonly prisma: PrismaService) {}

  pdf(id: string, actor: SessionUser): Promise<ReceiptPdfFile> {
    return this.renderPdf(id, runScope(actor), actor.id);
  }

  /** M5-03: the same receipt for the customer, only on her own runs. */
  pdfForCustomer(id: string, customerId: string): Promise<ReceiptPdfFile> {
    return this.renderPdf(id, customerRunScope(customerId), customerId);
  }

  async whatsappText(
    id: string,
    lang: WhatsappLang,
    actor: SessionUser,
  ): Promise<PaymentWhatsappTextDto> {
    const row = await this.load(id, runScope(actor));
    const text = buildReceiptWhatsappText(toSource(row), lang);
    this.logger.log(
      `Receipt WhatsApp text paymentId=${row.id} receipt=${row.receiptNumber} lang=${lang} by=${actor.id}`,
    );
    return { lang, text };
  }

  private async renderPdf(
    id: string,
    scope: Prisma.TripRunWhereInput,
    byId: string,
  ): Promise<ReceiptPdfFile> {
    const row = await this.load(id, scope);
    const content = await renderReceiptPdf(buildReceiptPdfView(toSource(row)));
    this.logger.log(
      `Receipt PDF downloaded paymentId=${row.id} receipt=${row.receiptNumber} by=${byId}`,
    );
    return { fileName: receiptFileName(row.receiptNumber), content };
  }

  /** A live payment on a live run inside `scope` (who may see which runs), else 404. */
  private async load(id: string, scope: Prisma.TripRunWhereInput): Promise<ReceiptRecord> {
    const row = await this.prisma.payment.findFirst({
      where: { id, deletedAt: null, tripRun: scope },
      select: RECEIPT_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(PAYMENT_NOT_FOUND_MESSAGE);
    }
    return row;
  }
}
