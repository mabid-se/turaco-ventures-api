import { Inject, Injectable, mixin, Param, type PipeTransform, type Type } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  isLongId,
  NO_ITEM_ID,
  readLeadAddress,
  readNumberAddress,
  readSlugAddress,
  readVendorAddress,
} from './readable-id.logic.js';

type Found = { id: string } | null;
type Lookup = (prisma: PrismaService, address: string) => Promise<Found>;

const select = { id: true } as const;

/** Reads the address, then finds the row; an address that cannot be one finds nothing. */
function lookup<Value>(
  read: (address: string) => Value | null,
  find: (prisma: PrismaService, value: Value) => Promise<Found>,
): Lookup {
  return async (prisma, address) => {
    const value = read(address);
    return value === null ? null : find(prisma, value);
  };
}

const LOOKUPS = {
  destination: lookup(readSlugAddress, (prisma, slug) =>
    prisma.destination.findUnique({ where: { slug }, select }),
  ),
  trip: lookup(readSlugAddress, (prisma, slug) =>
    prisma.trip.findUnique({ where: { slug }, select }),
  ),
  hotel: lookup(readSlugAddress, (prisma, slug) =>
    prisma.hotel.findUnique({ where: { slug }, select }),
  ),
  vehicle: lookup(readSlugAddress, (prisma, slug) =>
    prisma.vehicle.findUnique({ where: { slug }, select }),
  ),
  lead: lookup(readLeadAddress, (prisma, leadNumber) =>
    prisma.lead.findUnique({ where: { leadNumber }, select }),
  ),
  quotation: lookup(readNumberAddress('QT'), (prisma, number) =>
    prisma.quotation.findUnique({ where: { number }, select }),
  ),
  vendor: lookup(readVendorAddress, (prisma, codeNumber) =>
    prisma.vendor.findUnique({ where: { codeNumber }, select }),
  ),
  tripRun: lookup(readNumberAddress('TR'), (prisma, number) =>
    prisma.tripRun.findUnique({ where: { number }, select }),
  ),
  bookingRequest: lookup(readNumberAddress('BR'), (prisma, number) =>
    prisma.bookingRequest.findUnique({ where: { number }, select }),
  ),
  expense: lookup(readNumberAddress('EX'), (prisma, number) =>
    prisma.expense.findUnique({ where: { number }, select }),
  ),
} satisfies Record<string, Lookup>;

export type ReadableItem = keyof typeof LOOKUPS;

function createPipe(item: ReadableItem): Type<PipeTransform<string, Promise<string>>> {
  @Injectable()
  class ItemIdPipe implements PipeTransform<string, Promise<string>> {
    constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

    async transform(address: string): Promise<string> {
      if (isLongId(address)) return address.toLowerCase();
      const found = await LOOKUPS[item](this.prisma, address);
      return found?.id ?? NO_ITEM_ID;
    }
  }
  return mixin(ItemIdPipe);
}

/**
 * The `:id` of an item with its own page (M9-02): takes the readable id or the
 * long id and gives the controller the long id, so services and their ownership
 * checks stay as they are. It runs after the role check. An unknown address
 * becomes an id no row has, so it is answered exactly like a missing item.
 */
export function ItemId(item: ReadableItem): ParameterDecorator {
  return Param('id', createPipe(item));
}
