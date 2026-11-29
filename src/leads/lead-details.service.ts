import { Injectable } from '@nestjs/common';
import { toPakistanDateOnly } from '../common/listing/public-listing.logic.js';
import { normalizePhone } from '../common/phone/phone.logic.js';
import { LeadReferencesService } from '../public/leads/lead-references.service.js';
import type { LeadDetails, LeadDetailsPatch } from './lead-details.logic.js';
import { validationFailed } from './lead-writes.js';
import { checkLeadDetails } from './manual-lead.logic.js';

type PhonePair = { countryCode?: string; phoneNumber?: string };

/**
 * Checks a lead's details before staff save them (M4-01): the phone, the
 * combination rules, then whether the sent trip, destination, hotels and
 * vehicles exist and are not archived (Q2 B: published or not).
 */
@Injectable()
export class LeadDetailsService {
  constructor(private readonly references: LeadReferencesService) {}

  /** The phone in E.164, or `undefined` when neither half was sent. */
  phone(body: PhonePair): string | undefined {
    const { countryCode, phoneNumber } = body;
    if (countryCode === undefined && phoneNumber === undefined) {
      return undefined;
    }
    if (countryCode === undefined) {
      throw validationFailed([{ field: 'countryCode', message: 'Country code is required' }]);
    }
    if (phoneNumber === undefined) {
      throw validationFailed([{ field: 'phoneNumber', message: 'Phone number is required' }]);
    }
    const normalized = normalizePhone(countryCode, phoneNumber);
    if (!normalized.ok) {
      throw validationFailed([{ field: 'phoneNumber', message: normalized.message }]);
    }
    return normalized.phone;
  }

  /**
   * `sent` is what the request changed. Only sent references are looked up, so
   * an edit to the name still works after the lead's trip was archived; the
   * past-date rule runs only when dates were sent.
   */
  async check(details: LeadDetails, sent: LeadDetailsPatch): Promise<void> {
    const issues = checkLeadDetails(details, {
      today: toPakistanDateOnly(new Date()),
      checkPastStart: 'travelStartDate' in sent || 'travelEndDate' in sent,
    });
    if (issues.length > 0) {
      throw validationFailed(issues);
    }

    const tripSent = 'tripId' in sent || 'departureId' in sent;
    await this.references.validate(
      {
        requestType: details.requestType,
        tripId: tripSent ? details.tripId : null,
        departureId: tripSent ? details.departureId : null,
        destinationId: 'destinationId' in sent ? details.destinationId : null,
        hotels: 'hotels' in sent ? details.hotels : [],
        vehicles: 'vehicles' in sent ? details.vehicles : [],
      },
      { publishedOnly: false },
    );
  }
}
