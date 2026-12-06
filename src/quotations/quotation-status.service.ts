import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { SessionUser } from '../auth/auth.types.js';
import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import { historyNoteRows } from '../leads/lead-writes.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { QuotationDetailDto } from './dto/quotation-response.dto.js';
import { quotationScopeWhere } from './quotation-queries.js';
import { toDateOnly } from './quotation.mapper.js';
import {
  checkStatusChange,
  QUOTATION_NOT_FOUND_MESSAGE,
  shownStatus,
  STATUS_RACE_MESSAGE,
  statusChangedNote,
  type StatusTarget,
} from './quotations.logic.js';
import { QuotationsService } from './quotations.service.js';

/** M4-04: mark a quotation sent, accepted or rejected. Expiry needs no write (Q3 A). */
@Injectable()
export class QuotationStatusService {
  private readonly logger = new Logger(QuotationStatusService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly quotations: QuotationsService,
    private readonly audit: AuditService,
  ) {}

  async change(id: string, to: StatusTarget, actor: SessionUser): Promise<QuotationDetailDto> {
    const current = await this.prisma.quotation.findFirst({
      where: { id, deletedAt: null, ...quotationScopeWhere(actor) },
      select: { id: true, number: true, status: true, validUntil: true, leadId: true },
    });
    if (current === null) {
      throw new NotFoundException(QUOTATION_NOT_FOUND_MESSAGE);
    }
    const today = toPakistanDateOnly(new Date());
    const validUntil = toDateOnly(current.validUntil);
    const from = shownStatus(current.status, validUntil, today);
    const refusal = checkStatusChange({ from, to, validUntil, today });
    if (refusal !== null) {
      throw new ConflictException(refusal);
    }

    const at = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Applies only if nobody changed it since the read above (AC-9): a second
      // request at the same moment waits for the first, then matches no row.
      const { count } = await tx.quotation.updateMany({
        where: { id, status: current.status, validUntil: current.validUntil, deletedAt: null },
        data: to === 'sent' ? { status: to, sentAt: at } : { status: to, decidedAt: at },
      });
      if (count === 0) {
        throw new ConflictException(STATUS_RACE_MESSAGE);
      }
      await tx.leadNote.createMany({
        data: historyNoteRows(
          current.leadId,
          actor.id,
          [statusChangedNote(current.number, to)],
          at,
        ),
      });
      await this.audit.record(tx, {
        entity: 'quotation',
        entityId: id,
        actorId: actor.id,
        action: 'status_changed',
        subject: `Quotation ${current.number}`,
        before: { status: from },
        after: { status: to },
      });
    });

    this.logger.log(
      `Quotation status changed quotationId=${id} number=${current.number} from=${from} to=${to} by=${actor.id}`,
    );
    return this.quotations.findOne(id, actor);
  }
}
