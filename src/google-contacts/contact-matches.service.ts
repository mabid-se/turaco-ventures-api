import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

/** A reservation left by a crash runs out after this long. */
const RESERVATION_MS = 60_000;

/**
 * Which Google contact belongs to a phone (M9-03). A phone is reserved here
 * before Google is asked: the phone is unique, so of two staff pressing the
 * button at the same moment only one gets the reservation (AC-8).
 */
@Injectable()
export class ContactMatchesService {
  constructor(private readonly prisma: PrismaService) {}

  async find(phone: string): Promise<string | null> {
    const row = await this.prisma.googleContact.findUnique({
      where: { phone },
      select: { resourceName: true },
    });
    return row?.resourceName ?? null;
  }

  /** The contact is gone from Google. The row is emptied, never deleted. */
  async forget(phone: string, resourceName: string): Promise<void> {
    await this.prisma.googleContact.updateMany({
      where: { phone, resourceName },
      data: { resourceName: null },
    });
  }

  /** The reservation's own time, or `null` when someone else has it (or a contact is saved). */
  async reserve(phone: string): Promise<Date | null> {
    const now = new Date();
    await this.prisma.googleContact.createMany({ data: [{ phone }], skipDuplicates: true });
    const { count } = await this.prisma.googleContact.updateMany({
      where: {
        phone,
        resourceName: null,
        OR: [
          { reservedAt: null },
          { reservedAt: { lt: new Date(now.getTime() - RESERVATION_MS) } },
        ],
      },
      data: { reservedAt: now },
    });
    return count === 1 ? now : null;
  }

  /** Starts the minute again; `null` when it ran out and someone else took the phone. */
  async renew(phone: string, reservedAt: Date): Promise<Date | null> {
    const now = new Date();
    const { count } = await this.prisma.googleContact.updateMany({
      where: { phone, reservedAt },
      data: { reservedAt: now },
    });
    return count === 1 ? now : null;
  }

  async release(phone: string, reservedAt: Date): Promise<void> {
    await this.prisma.googleContact.updateMany({
      where: { phone, reservedAt },
      data: { reservedAt: null },
    });
  }
}
