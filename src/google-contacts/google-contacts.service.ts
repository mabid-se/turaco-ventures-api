import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { hasPermission } from '../auth/permissions.js';
import { ShownUnavailableException } from '../common/errors/shown-unavailable.exception.js';
import { AppConfigService } from '../config/app-config.service.js';
import { leadScopeWhere } from '../leads/lead-filters.js';
import { historyNoteRows } from '../leads/lead-writes.js';
import { LEAD_NOT_FOUND_MESSAGE, leadScope } from '../leads/leads.logic.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ContactMatchesService } from './contact-matches.service.js';
import type { AddedGoogleContactCardDto, GoogleContactCardDto } from './dto/google-contact.dto.js';
import {
  buildContactUpdate,
  buildNewContact,
  CONTACT_ADDED_NOTE,
  CONTACT_GONE_MESSAGE,
  CONTACT_UPDATED_NOTE,
  contactLink,
  findByPhone,
  findDifferences,
  GOOGLE_NOT_ANSWERING_MESSAGE,
  GOOGLE_NOT_SET_UP_MESSAGE,
  type GoogleContact,
  type LeadContact,
} from './google-contacts.logic.js';
import { createPeopleClient, describePeopleFailure, type PeopleClient } from './people-client.js';

/** How long a second press waits for the first one, and how often it looks. */
const WAIT_MS = 10_000;
const LOOK_AGAIN_MS = 250;

type Lead = LeadContact & { id: string };
type Press = { lead: Lead; client: PeopleClient; actor: SessionUser };

/** The card of a lead without a contact in Google. */
function emptyCard(status: 'off' | 'not_added'): GoogleContactCardDto {
  return { status, contact: null, differences: [], openUrl: null };
}

function savedCard(lead: Lead, contact: GoogleContact, actor: SessionUser): GoogleContactCardDto {
  return {
    status: 'saved',
    contact: {
      name: contact.name,
      phones: contact.phones.map((row) => row.value),
      emails: contact.emails.map((row) => row.value),
    },
    differences: findDifferences(lead, contact),
    openUrl: hasPermission(actor.role, 'google-contacts:link')
      ? contactLink(contact.resourceName)
      : null,
  };
}

/** M9-03: a lead's card in the company's Google Contacts. */
@Injectable()
export class GoogleContactsService {
  private readonly logger = new Logger(GoogleContactsService.name);
  private client: PeopleClient | undefined;
  /** Google wants the changes of one account one after another. */
  private lastChange: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly matches: ContactMatchesService,
  ) {}

  async findCard(id: string, actor: SessionUser): Promise<GoogleContactCardDto> {
    const lead = await this.findLead(id, actor);
    const client = this.findClient();
    if (client === undefined) return emptyCard('off');
    const contact = await this.findSaved(lead, client);
    return contact === null ? emptyCard('not_added') : savedCard(lead, contact, actor);
  }

  /** AC-1, AC-2, AC-8: shows the contact with the lead's phone, or adds one. */
  async add(id: string, actor: SessionUser): Promise<AddedGoogleContactCardDto> {
    const press = await this.startPress(id, actor);
    const { lead, client } = press;
    const giveUpAt = Date.now() + WAIT_MS;
    for (;;) {
      const saved = await this.findSaved(lead, client);
      if (saved !== null) return { ...savedCard(lead, saved, actor), added: false };
      const reservedAt = await this.matches.reserve(lead.phone);
      if (reservedAt !== null) return this.findOrCreate(press, reservedAt);
      if (Date.now() >= giveUpAt) throw new ShownUnavailableException(GOOGLE_NOT_ANSWERING_MESSAGE);
      await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS));
    }
  }

  /** AC-6: gives the contact the lead's details; the only change to an existing contact. */
  async update(id: string, actor: SessionUser): Promise<GoogleContactCardDto> {
    const { lead, client } = await this.startPress(id, actor);
    return this.inOrder(async () => {
      const before = await this.findSaved(lead, client);
      if (before === null) throw new ConflictException(CONTACT_GONE_MESSAGE);
      if (findDifferences(lead, before).length === 0) return savedCard(lead, before, actor);

      const after = await this.sendUpdate(lead, client, before);
      await this.prisma.leadNote.createMany({
        data: historyNoteRows(id, actor.id, [CONTACT_UPDATED_NOTE]),
      });
      this.logger.log(`Google contact updated leadId=${id} by=${actor.id}`);
      return savedCard(lead, after, actor);
    });
  }

  private async findOrCreate(press: Press, reservedAt: Date): Promise<AddedGoogleContactCardDto> {
    const { lead, client, actor } = press;
    let held = reservedAt;
    try {
      const found = await this.ask(lead.id, () => this.search(client, lead.phone));
      const contact =
        found ??
        (await this.inOrder(async () => {
          // Reading a long list may take longer than the reservation lasts.
          const renewed = await this.matches.renew(lead.phone, held);
          if (renewed === null) throw new ShownUnavailableException(GOOGLE_NOT_ANSWERING_MESSAGE);
          held = renewed;
          return this.ask(lead.id, () => client.create(buildNewContact(lead)));
        }));
      const added = found === null;
      await this.remember(press, contact.resourceName, added);
      return { ...savedCard(lead, contact, actor), added };
    } catch (error) {
      await this.matches.release(lead.phone, held);
      throw error;
    }
  }

  /** The match and its history note are saved together. */
  private async remember(press: Press, resourceName: string, added: boolean): Promise<void> {
    const { lead, actor } = press;
    await this.prisma.$transaction(async (tx) => {
      await tx.googleContact.update({
        where: { phone: lead.phone },
        data: { resourceName, reservedAt: null },
      });
      if (added) {
        await tx.leadNote.createMany({
          data: historyNoteRows(lead.id, actor.id, [CONTACT_ADDED_NOTE]),
        });
      }
    });
    if (added) this.logger.log(`Google contact added leadId=${lead.id} by=${actor.id}`);
  }

  /** When the contact changed since it was read, reads it again and tries once more. */
  private async sendUpdate(
    lead: Lead,
    client: PeopleClient,
    before: GoogleContact,
  ): Promise<GoogleContact> {
    const send = (contact: GoogleContact) =>
      this.ask(lead.id, () => client.update(buildContactUpdate(lead, contact)));
    let result = await send(before);
    if (result === 'changed') {
      const again = await this.findSaved(lead, client);
      if (again !== null && findDifferences(lead, again).length === 0) return again;
      result = again === null ? 'gone' : await send(again);
    }
    if (result === 'gone') {
      await this.matches.forget(lead.phone, before.resourceName);
      throw new ConflictException(CONTACT_GONE_MESSAGE);
    }
    if (result === 'changed') throw new ShownUnavailableException(GOOGLE_NOT_ANSWERING_MESSAGE);
    return result;
  }

  /** The remembered contact as it is in Google now (AC-4). */
  private async findSaved(lead: Lead, client: PeopleClient): Promise<GoogleContact | null> {
    const resourceName = await this.matches.find(lead.phone);
    if (resourceName === null) return null;
    const contact = await this.ask(lead.id, () => client.get(resourceName));
    if (contact === null) await this.matches.forget(lead.phone, resourceName);
    return contact;
  }

  private async search(client: PeopleClient, phone: string): Promise<GoogleContact | null> {
    for await (const page of client.pages()) {
      const found = findByPhone(page, phone);
      if (found !== null) return found;
    }
    return null;
  }

  /** Any failure at Google is logged with a safe reason and answered `503` (AC-9). */
  private async ask<T>(leadId: string, call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      const reason = describePeopleFailure(error);
      this.logger.error(`Google Contacts failed leadId=${leadId} reason=${reason}`);
      throw new ShownUnavailableException(GOOGLE_NOT_ANSWERING_MESSAGE);
    }
  }

  private inOrder<T>(change: () => Promise<T>): Promise<T> {
    const run = this.lastChange.then(change);
    this.lastChange = run.catch(() => undefined);
    return run;
  }

  private async startPress(id: string, actor: SessionUser): Promise<Press> {
    const lead = await this.findLead(id, actor);
    const client = this.findClient();
    if (client === undefined) throw new ShownUnavailableException(GOOGLE_NOT_SET_UP_MESSAGE);
    return { lead, client, actor };
  }

  private findClient(): PeopleClient | undefined {
    const credentials = this.config.googleContacts;
    if (credentials === undefined) return undefined;
    this.client ??= createPeopleClient(credentials);
    return this.client;
  }

  private async findLead(id: string, actor: SessionUser): Promise<Lead> {
    const lead = await this.prisma.lead.findFirst({
      where: { id, deletedAt: null, ...leadScopeWhere(leadScope(actor)) },
      select: { id: true, name: true, phone: true, email: true },
    });
    if (lead === null) throw new NotFoundException(LEAD_NOT_FOUND_MESSAGE);
    return lead;
  }
}
