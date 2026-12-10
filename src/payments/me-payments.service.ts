import { Injectable } from '@nestjs/common';
import { resolvePage, type PageQueryDto } from '../common/http/page-query.dto.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { MyPaymentListDto } from './dto/my-payment.dto.js';
import { toMyPayment } from './me-payments.logic.js';
import { customerRunScope } from './payment-scope.js';

/** Only customer-facing columns: never the note, the receiver or the run notes (AC-4). */
const MY_PAYMENT_SELECT = {
  id: true,
  receiptNumber: true,
  amount: true,
  method: true,
  paidAt: true,
  reference: true,
  tripRun: {
    select: {
      title: true,
      quotation: { select: { id: true, number: true, userId: true, deletedAt: true } },
    },
  },
} satisfies Prisma.PaymentSelect;

/**
 * M5-03: the signed-in customer's payments. Every query is filtered by the
 * session user's id; the receipt PDF is served by PaymentReceiptService.
 */
@Injectable()
export class MePaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(customerId: string, query: PageQueryDto): Promise<MyPaymentListDto> {
    const { page, pageSize, skip, take } = resolvePage(query);
    const where = { deletedAt: null, tripRun: customerRunScope(customerId) };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        select: MY_PAYMENT_SELECT,
        orderBy: [{ paidAt: 'desc' }, { receiptNumber: 'desc' }],
        skip,
        take,
      }),
    ]);
    return {
      data: rows.map((row) => toMyPayment(row, customerId)),
      meta: { page, pageSize, total },
    };
  }
}
