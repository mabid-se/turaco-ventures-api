import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { AppConfigService } from '../config/app-config.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { QuotationWhatsappTextDto } from './dto/quotation-whatsapp-text.dto.js';
import { quotationShareUrl } from './public-quote.logic.js';
import { quotationScopeWhere } from './quotation-queries.js';
import { toDateOnly } from './quotation.mapper.js';
import { QUOTATION_NOT_FOUND_MESSAGE } from './quotations.logic.js';
import {
  buildWhatsappText,
  pickDestination,
  type WhatsappLang,
  type WhatsappTextSource,
} from './whatsapp-text.logic.js';

/** Only customer-facing columns, so cost data never enters the text (AC-7). */
const WHATSAPP_SELECT = {
  number: true,
  validUntil: true,
  travelStartDate: true,
  total: true,
  shareToken: true,
  lead: {
    select: {
      name: true,
      days: true,
      adults: true,
      children: true,
      destinationText: true,
      trip: { select: { title: true } },
      destination: { select: { name: true } },
    },
  },
  items: { orderBy: { position: 'asc' }, select: { description: true } },
} satisfies Prisma.QuotationSelect;

type WhatsappRow = Prisma.QuotationGetPayload<{ select: typeof WHATSAPP_SELECT }>;

/** The saved row in the shape the text builder reads; `shareUrl` is the M4-06 link. */
function toSource(row: WhatsappRow, shareUrl: string | null): WhatsappTextSource {
  const { lead } = row;
  return {
    number: row.number,
    customerName: lead.name,
    destination: pickDestination({
      tripTitle: lead.trip?.title ?? null,
      destinationName: lead.destination?.name ?? null,
      destinationText: lead.destinationText,
    }),
    travelStartDate: row.travelStartDate === null ? null : toDateOnly(row.travelStartDate),
    days: lead.days,
    adults: lead.adults,
    children: lead.children,
    lines: row.items.map((item) => item.description),
    total: row.total,
    validUntil: toDateOnly(row.validUntil),
    shareUrl,
  };
}

/** M4-07: the WhatsApp message of a saved quotation. Read only; nothing is written. */
@Injectable()
export class QuotationWhatsappService {
  private readonly logger = new Logger(QuotationWhatsappService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async text(
    id: string,
    lang: WhatsappLang,
    actor: SessionUser,
  ): Promise<QuotationWhatsappTextDto> {
    const row = await this.prisma.quotation.findFirst({
      where: { id, deletedAt: null, ...quotationScopeWhere(actor) },
      select: WHATSAPP_SELECT,
    });
    if (row === null) {
      throw new NotFoundException(QUOTATION_NOT_FOUND_MESSAGE);
    }

    const shareUrl =
      row.shareToken === null ? null : quotationShareUrl(this.config.webUrl, row.shareToken);
    const text = buildWhatsappText(toSource(row, shareUrl), lang);

    this.logger.log(
      `Quotation WhatsApp text quotationId=${id} number=${row.number} lang=${lang} by=${actor.id}`,
    );
    return { lang, text };
  }
}
