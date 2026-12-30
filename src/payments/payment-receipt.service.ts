import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { renderReceiptPdf } from '../pdf/receipt.template.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  PHOTO_ITEM_SELECT,
  PHOTO_LEAD_SELECT,
  QuotationPhotoService,
  TRIP_PHOTOS,
  tripPhotoRow,
} from '../quotations/quotation-photo.service.js';
import { PLAN_SELECT } from '../quotations/quotation-plan.js';
import type { WhatsappLang } from '../quotations/whatsapp-text.logic.js';
import type { PaymentWhatsappTextDto } from './dto/payment-whatsapp-text.dto.js';
import { customerRunScope, runScope } from './payment-scope.js';
import { PAYMENT_NOT_FOUND_MESSAGE } from './payments.logic.js';
import { ReceiptStampService } from './receipt-stamp.service.js';
import { buildReceiptWhatsappText } from './receipt-whatsapp.logic.js';
import {
  buildReceiptPdfView,
  paidUpTo,
  paymentsUpTo,
  receiptFileName,
  type ReceiptPdfSource,
  type ReceiptSource,
} from './receipt.logic.js';

export type ReceiptPdfFile = { fileName: string; content: Buffer };

/** The run's live payments, for "paid so far" and the list on the PDF. */
const RUN_SELECT = {
  title: true,
  startDate: true,
  endDate: true,
  customerName: true,
  payments: {
    where: { deletedAt: null },
    select: { receiptNumber: true, paidAt: true, amount: true, method: true },
  },
} satisfies Prisma.TripRunSelect;

const PAYMENT_SELECT = {
  id: true,
  receiptNumber: true,
  amount: true,
  method: true,
  paidAt: true,
  reference: true,
} satisfies Prisma.PaymentSelect;

/** The WhatsApp text: never the payment note or the lead's contact details. */
const TEXT_SELECT = {
  ...PAYMENT_SELECT,
  tripRun: { select: { ...RUN_SELECT, quotation: { select: { total: true } } } },
} satisfies Prisma.PaymentSelect;

/** The PDF (M9-11): also the customer's phone and city, never the email, note or costs. */
const PDF_SELECT = {
  ...PAYMENT_SELECT,
  tripRun: {
    select: {
      ...RUN_SELECT,
      peopleCount: true,
      trip: { select: TRIP_PHOTOS },
      quotation: {
        select: {
          number: true,
          total: true,
          title: true,
          adults: true,
          children: true,
          inclusions: PLAN_SELECT.inclusions,
          items: {
            orderBy: { position: 'asc' },
            select: { description: true, ...PHOTO_ITEM_SELECT },
          },
          lead: {
            select: {
              leadNumber: true,
              profession: true,
              city: true,
              phone: true,
              ...PHOTO_LEAD_SELECT,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.PaymentSelect;

type TextRow = Prisma.PaymentGetPayload<{ select: typeof TEXT_SELECT }>;
type PdfRow = Prisma.PaymentGetPayload<{ select: typeof PDF_SELECT }>;

/** `@db.Date` columns come back as midnight UTC; keep the calendar day only. */
function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function toSource(row: TextRow): ReceiptSource {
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

function toPdfSource(row: PdfRow): ReceiptPdfSource {
  const { peopleCount, payments, quotation } = row.tripRun;
  return { ...toSource(row), peopleCount, payments: paymentsUpTo(row, payments), quotation };
}

/**
 * M6-04: the receipt PDF and WhatsApp text of a saved payment, made fresh on
 * each request from the saved rows. Read only; nothing is written or stored.
 */
@Injectable()
export class PaymentReceiptService {
  private readonly logger = new Logger(PaymentReceiptService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly photos: QuotationPhotoService,
    private readonly stamps: ReceiptStampService,
  ) {}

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
    const row = await this.prisma.payment.findFirst({
      where: livePayment(id, runScope(actor)),
      select: TEXT_SELECT,
    });
    if (row === null) throw new NotFoundException(PAYMENT_NOT_FOUND_MESSAGE);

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
    const row = await this.prisma.payment.findFirst({
      where: livePayment(id, scope),
      select: PDF_SELECT,
    });
    if (row === null) throw new NotFoundException(PAYMENT_NOT_FOUND_MESSAGE);

    const { quotation, trip } = row.tripRun;
    const [photo, stamp] = await Promise.all([
      this.photos.load(quotation ?? tripPhotoRow(trip)),
      this.stamps.load(),
    ]);
    const view = buildReceiptPdfView(toPdfSource(row), stamp.isSigned);
    const content = await renderReceiptPdf(view, { photo, stamp: stamp.image });
    this.logger.log(
      `Receipt PDF downloaded paymentId=${row.id} receipt=${row.receiptNumber} by=${byId}`,
    );
    return { fileName: receiptFileName(row.receiptNumber), content };
  }
}

/** A live payment on a live run inside `scope` (who may see which runs). */
function livePayment(id: string, scope: Prisma.TripRunWhereInput): Prisma.PaymentWhereInput {
  return { id, deletedAt: null, tripRun: scope };
}
