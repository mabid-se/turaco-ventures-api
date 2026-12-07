import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { LeadRequestTypeValue } from './public-leads.logic.js';
import { buildDuplicateNoteText } from './public-leads.logic.js';

/** `new`, `in_discussion`, `quoted` and `postponed` are open; the rest do not block. */
export const OPEN_LEAD_STATUSES = ['new', 'in_discussion', 'quoted', 'postponed'] as const;

export type DuplicateLookupInput = {
  phone: string;
  requestType: LeadRequestTypeValue;
  tripId: string | null;
  destinationId: string | null;
  destinationText: string | null;
  travelStartDate: Date | null;
  hotelIds: readonly string[];
  vehicleIds: readonly string[];
};

/**
 * The duplicate rules from the M1 milestone. All queries run inside the
 * caller's transaction, after the per-phone lock, so two identical requests
 * cannot both create a lead.
 */
@Injectable()
export class LeadDuplicatesService {
  async findOpenLeadId(
    tx: Prisma.TransactionClient,
    input: DuplicateLookupInput,
  ): Promise<string | null> {
    if (input.requestType === 'general') {
      return null;
    }

    const lead = await tx.lead.findFirst({
      where: this.buildWhere(input),
      select: { id: true },
    });

    return lead?.id ?? null;
  }

  async addDuplicateNote(tx: Prisma.TransactionClient, leadId: string, now: Date): Promise<void> {
    await tx.leadNote.create({
      data: { leadId, text: buildDuplicateNoteText(now), kind: 'history' },
    });
  }

  private buildWhere(input: DuplicateLookupInput): Prisma.LeadWhereInput {
    const where: Prisma.LeadWhereInput = {
      phone: input.phone,
      requestType: input.requestType,
      source: 'website',
      status: { in: [...OPEN_LEAD_STATUSES] },
      deletedAt: null,
      travelStartDate: input.travelStartDate,
    };

    if (input.requestType === 'trip') {
      this.applyTripKey(where, input);
    }
    if (input.requestType === 'hotel') {
      if (input.hotelIds.length > 0) {
        where.items = { some: { kind: 'hotel', hotelId: { in: [...input.hotelIds] } } };
      } else {
        // "Let us choose a hotel": match only an open lead that named no hotel,
        // with the same destination (or its text) and check-in date.
        where.items = { none: { kind: 'hotel', hotelId: { not: null } } };
        this.applyDestinationKey(where, input);
      }
    }
    if (input.requestType === 'transport') {
      // M4-13: a "not sure" request (no vehicle) matches an open lead with no vehicle.
      where.items =
        input.vehicleIds.length > 0
          ? { some: { kind: 'vehicle', vehicleId: { in: [...input.vehicleIds] } } }
          : { none: { kind: 'vehicle', vehicleId: { not: null } } };
    }

    return where;
  }

  private applyTripKey(where: Prisma.LeadWhereInput, input: DuplicateLookupInput): void {
    if (input.tripId !== null) {
      where.tripId = input.tripId;
      return;
    }

    where.tripId = null;
    this.applyDestinationKey(where, input);
  }

  private applyDestinationKey(where: Prisma.LeadWhereInput, input: DuplicateLookupInput): void {
    if (input.destinationId !== null) {
      where.destinationId = input.destinationId;
      return;
    }

    where.destinationId = null;
    where.destinationText =
      input.destinationText === null
        ? null
        : { equals: input.destinationText, mode: 'insensitive' };
  }
}
