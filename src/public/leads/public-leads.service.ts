import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { toPakistanDateOnly } from '../../common/listing/public-listing.logic.js';
import { normalizePhone } from '../../common/phone/phone.logic.js';
import { TurnstileFailedException } from '../../common/turnstile/turnstile-failed.exception.js';
import { TurnstileVerifier } from '../../common/turnstile/turnstile.service.js';
import type { LeadRequestType, Prisma } from '../../generated/prisma/client.js';
import { nextLeadNumber } from '../../leads/lead-number.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { CreateContactRequestDto } from './dto/create-contact-request.dto.js';
import type { CreateQuoteRequestDto } from './dto/create-quote-request.dto.js';
import type { LeadCreatedResponseDto } from './dto/lead-created-response.dto.js';
import { LeadDuplicatesService } from './lead-duplicates.service.js';
import type { ValidatedLeadReferences } from './lead-references.service.js';
import { LeadReferencesService } from './lead-references.service.js';
import {
  buildAddOnNote,
  normalizeDestinationText,
  trimOrNull,
  validateLeadDates,
  validateLeadRequestRules,
  type LeadRuleIssue,
} from './public-leads.logic.js';

const DUPLICATE_MESSAGE = 'This request is already with our team';

type ValidatedQuoteInput = {
  requestType: LeadRequestType;
  phone: string;
  destinationText: string | null;
  days: number | null;
  rooms: number | null;
  startDate: Date | null;
  endDate: Date | null;
};

/** Everything about the new lead except its number, which is given out on save. */
type NewLeadData = Omit<Prisma.LeadUncheckedCreateInput, 'leadNumber'>;

type PreparedQuote = ValidatedQuoteInput & {
  references: ValidatedLeadReferences;
  leadData: NewLeadData;
};

function validationError(errors: LeadRuleIssue[]): BadRequestException {
  return new BadRequestException({ message: 'Validation failed', errors });
}

function toDateOrNull(value: string | undefined): Date | null {
  return value === undefined ? null : new Date(`${value}T00:00:00.000Z`);
}

/**
 * The two public write endpoints. Turnstile runs before the database work so a
 * slow external call never holds a transaction; the duplicate check and the
 * insert then run together under one per-phone lock.
 */
@Injectable()
export class PublicLeadsService {
  private readonly logger = new Logger(PublicLeadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly turnstile: TurnstileVerifier,
    private readonly references: LeadReferencesService,
    private readonly duplicates: LeadDuplicatesService,
  ) {}

  async createQuoteRequest(
    dto: CreateQuoteRequestDto,
    remoteIp: string | undefined,
    userId: string | null,
  ): Promise<LeadCreatedResponseDto> {
    await this.assertHuman(dto.turnstileToken, dto.website, remoteIp);

    // M5-06 AC-8: a signed-in customer's request is linked to their account.
    const prepared = await this.prepareQuote(dto);
    const leadData = { ...prepared.leadData, userId };
    const result = await this.saveQuote(dto.submissionKey, { ...prepared, leadData });

    if (result.kind === 'duplicate') {
      throw new ConflictException({ message: DUPLICATE_MESSAGE, errors: [] });
    }

    const addOnNote = buildAddOnNote({
      requestType: prepared.requestType,
      hotelCount: (dto.hotels?.length ?? 0) + (prepared.rooms === null ? 0 : 1),
      vehicleCount: dto.vehicles?.length ?? 0,
    });

    return {
      data: {
        leadId: result.lead.id,
        requestType: result.lead.requestType,
        ...(addOnNote === null ? {} : { addOnNote }),
      },
    };
  }

  async createContact(
    dto: CreateContactRequestDto,
    remoteIp: string | undefined,
    userId: string | null,
  ): Promise<LeadCreatedResponseDto> {
    await this.assertHuman(dto.turnstileToken, dto.website, remoteIp);

    const data: NewLeadData = {
      userId,
      name: dto.name.trim(),
      phone: this.requirePhone(dto.countryCode, dto.phoneNumber),
      preferredContact: dto.preferredContact ?? 'whatsapp',
      email: trimOrNull(dto.email),
      city: trimOrNull(dto.city),
      requestType: 'general',
      source: 'website',
      status: 'new',
      notes: trimOrNull(dto.message),
    };
    const lead = await this.prisma.$transaction((tx) => this.insertLead(tx, data));

    return { data: { leadId: lead.id, requestType: lead.requestType } };
  }

  private validateQuoteInput(dto: CreateQuoteRequestDto): ValidatedQuoteInput {
    const requestType = dto.requestType ?? 'trip';
    const phone = this.requirePhone(dto.countryCode, dto.phoneNumber);
    const travelStartDate = dto.travelStartDate ?? null;
    const travelEndDate = dto.travelEndDate ?? null;
    const dates = validateLeadDates({
      requestType,
      travelStartDate,
      travelEndDate,
      today: toPakistanDateOnly(new Date()),
    });
    if (!dates.ok) {
      throw validationError([{ field: dates.field, message: dates.message }]);
    }

    const days = dates.days ?? dto.days ?? null;
    const destinationText = normalizeDestinationText(dto.destinationText);
    this.assertRequestRules(dto, requestType, destinationText, days);

    return {
      requestType,
      phone,
      destinationText,
      days,
      rooms: dto.rooms ?? null,
      startDate: toDateOrNull(dto.travelStartDate),
      endDate: toDateOrNull(dto.travelEndDate),
    };
  }

  private assertRequestRules(
    dto: CreateQuoteRequestDto,
    requestType: LeadRequestType,
    destinationText: string | null,
    days: number | null,
  ): void {
    const issues = validateLeadRequestRules({
      requestType,
      tripId: dto.tripId ?? null,
      departureId: dto.departureId ?? null,
      destinationId: dto.destinationId ?? null,
      destinationText,
      travelStartDate: dto.travelStartDate ?? null,
      travelEndDate: dto.travelEndDate ?? null,
      days,
      rooms: dto.rooms ?? null,
      hotels: dto.hotels ?? [],
      vehicles: dto.vehicles ?? [],
    });

    if (issues.length > 0) {
      throw validationError(issues);
    }
  }

  private async prepareQuote(dto: CreateQuoteRequestDto): Promise<PreparedQuote> {
    const input = this.validateQuoteInput(dto);
    const references = await this.references.validate({
      requestType: input.requestType,
      tripId: dto.tripId ?? null,
      departureId: dto.departureId ?? null,
      destinationId: dto.destinationId ?? null,
      hotels: dto.hotels ?? [],
      vehicles: dto.vehicles ?? [],
    });

    return { ...input, references, leadData: this.buildLeadData(dto, input, references) };
  }

  private buildLeadData(
    dto: CreateQuoteRequestDto,
    input: ValidatedQuoteInput,
    references: ValidatedLeadReferences,
  ): NewLeadData {
    return {
      name: dto.name.trim(),
      phone: input.phone,
      preferredContact: dto.preferredContact,
      email: trimOrNull(dto.email),
      city: dto.city.trim(),
      requestType: input.requestType,
      tripId: references.tripId,
      departureId: dto.departureId ?? null,
      destinationId: references.destinationId,
      destinationText: input.destinationText,
      startCity: trimOrNull(dto.startCity),
      travelStartDate: input.startDate,
      travelEndDate: input.endDate,
      days: input.days,
      adults: dto.adults,
      children: dto.children ?? 0,
      category: dto.category ?? null,
      source: 'website',
      status: 'new',
      notes: trimOrNull(dto.notes),
      submissionKey: dto.submissionKey,
    };
  }

  private async saveQuote(
    submissionKey: string,
    prepared: PreparedQuote,
  ): Promise<
    | { kind: 'existing'; lead: { id: string; requestType: LeadRequestType } }
    | { kind: 'duplicate' }
    | { kind: 'created'; lead: { id: string; requestType: LeadRequestType } }
  > {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${prepared.phone})::bigint)`;

      const existing = await tx.lead.findUnique({
        where: { submissionKey },
        select: { id: true, requestType: true },
      });
      if (existing !== null) {
        return { kind: 'existing' as const, lead: existing };
      }

      const duplicateId = await this.duplicates.findOpenLeadId(tx, {
        phone: prepared.phone,
        requestType: prepared.requestType,
        tripId: prepared.references.tripId,
        destinationId: prepared.references.destinationId,
        destinationText: prepared.destinationText,
        travelStartDate: prepared.startDate,
        hotelIds: prepared.references.hotelItems.map((item) => item.hotelId),
        vehicleIds: prepared.references.vehicleItems.map((item) => item.vehicleId),
      });
      if (duplicateId !== null) {
        await this.duplicates.addDuplicateNote(tx, duplicateId, new Date());
        return { kind: 'duplicate' as const };
      }

      const lead = await this.insertLead(tx, prepared.leadData);

      const items = this.buildLeadItems(lead.id, prepared);
      if (items.length > 0) {
        await tx.leadItem.createMany({ data: items });
      }

      return { kind: 'created' as const, lead };
    });
  }

  /**
   * Saves the lead with the next lead number (M2-13). The number's month and
   * `createdAt` use the same instant, so they always agree.
   */
  private async insertLead(
    tx: Prisma.TransactionClient,
    data: NewLeadData,
  ): Promise<{ id: string; requestType: LeadRequestType }> {
    const receivedAt = new Date();
    const leadNumber = await nextLeadNumber(tx, receivedAt);
    const lead = await tx.lead.create({
      data: { ...data, leadNumber, createdAt: receivedAt },
      select: { id: true, requestType: true },
    });
    this.logger.log(`Lead created leadId=${lead.id} leadNumber=${leadNumber}`);
    return lead;
  }

  private buildLeadItems(
    leadId: string,
    prepared: PreparedQuote,
  ): Prisma.LeadItemCreateManyInput[] {
    const { references } = prepared;
    const roomsLine =
      prepared.requestType === 'hotel' &&
      references.hotelItems.length === 0 &&
      prepared.rooms !== null
        ? [
            {
              leadId,
              kind: 'hotel' as const,
              hotelId: null,
              roomTypeId: null,
              rooms: prepared.rooms,
            },
          ]
        : [];

    return [
      ...references.hotelItems.map((item) => ({
        leadId,
        kind: 'hotel' as const,
        hotelId: item.hotelId,
        roomTypeId: item.roomTypeId,
        rooms: item.rooms,
      })),
      ...roomsLine,
      ...references.vehicleItems.map((item) => ({
        leadId,
        kind: 'vehicle' as const,
        vehicleId: item.vehicleId,
        vehicles: item.vehicles,
      })),
    ];
  }

  private async assertHuman(
    token: string,
    website: string | undefined,
    remoteIp: string | undefined,
  ): Promise<void> {
    if (website !== undefined && website.length > 0) {
      throw validationError([{ field: 'website', message: 'must be empty' }]);
    }

    const result = await this.turnstile.verify(token, remoteIp);
    if (!result.success) {
      throw new TurnstileFailedException();
    }
  }

  private requirePhone(countryCode: string, phoneNumber: string): string {
    const normalized = normalizePhone(countryCode, phoneNumber);
    if (!normalized.ok) {
      throw validationError([{ field: 'phoneNumber', message: normalized.message }]);
    }
    return normalized.phone;
  }
}
