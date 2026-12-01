import type { PrismaClient } from '../../src/generated/prisma/client.js';
import {
  createDeparture,
  createDestination,
  createHotel,
  createHotelRate,
  createHotelRoomType,
  createTrip,
  createVehicle,
  createVehicleRate,
} from './public-content.factory.js';

/**
 * Content a quotation can price (M4-03): one room type at PKR 8,000 a night
 * (cost 6,000), one coaster at PKR 30,000 a day (cost 25,000), and a trip at
 * PKR 45,000 with a departure at PKR 40,000. The rates have no dates, so they
 * are valid on any travel day.
 */
export type PricedContent = {
  hotelName: string;
  roomTypeId: string;
  roomTypeName: string;
  hotelRateId: string;
  vehicleId: string;
  vehicleName: string;
  vehicleRateId: string;
  tripId: string;
  tripTitle: string;
  departureId: string;
};

export async function createPricedContent(prisma: PrismaClient): Promise<PricedContent> {
  const destination = await createDestination(prisma);
  const hotel = await createHotel(prisma, destination.id);
  const roomType = await createHotelRoomType(prisma, hotel.id);
  const hotelRate = await createHotelRate(prisma, roomType.id, { pricePerNight: 8_000 });
  await prisma.hotelRate.update({ where: { id: hotelRate.id }, data: { costPrice: 6_000 } });

  const vehicle = await createVehicle(prisma, { type: 'coaster' });
  const vehicleRate = await createVehicleRate(prisma, vehicle.id, { pricePerDay: 30_000 });
  await prisma.vehicleRate.update({ where: { id: vehicleRate.id }, data: { costPrice: 25_000 } });

  const trip = await createTrip(prisma, { basePrice: 45_000 });
  const departure = await createDeparture(prisma, trip.id, { priceOverride: 40_000 });

  return {
    hotelName: hotel.name,
    roomTypeId: roomType.id,
    roomTypeName: roomType.name,
    hotelRateId: hotelRate.id,
    vehicleId: vehicle.id,
    vehicleName: vehicle.name,
    vehicleRateId: vehicleRate.id,
    tripId: trip.id,
    tripTitle: trip.title,
    departureId: departure.id,
  };
}

/** The section 10 worked example lines plus a trip line for two adults. */
export function workedExampleItems(content: PricedContent): Array<Record<string, unknown>> {
  return [
    { kind: 'hotel', roomTypeId: content.roomTypeId, rooms: 3, nights: 4 },
    { kind: 'vehicle', vehicleId: content.vehicleId, vehicles: 1, days: 5 },
    { kind: 'extra', description: 'Guide', quantity: 1, unitPrice: 10_000 },
    {
      kind: 'trip',
      tripId: content.tripId,
      departureId: content.departureId,
      adults: 2,
      children: 0,
    },
  ];
}

/** A create body for the lead: worked example, PKR 6,000 discount, total PKR 330,000. */
export function quotationBody(
  leadId: string,
  content: PricedContent,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    leadId,
    type: 'trip',
    level: 'quick',
    travelStartDate: '2027-07-05',
    discount: 6_000,
    items: workedExampleItems(content),
    ...overrides,
  };
}

/** Today's Pakistan calendar day plus `days`, as `YYYY-MM-DD`. */
export function pakistanDayPlus(days: number, now: Date = new Date()): string {
  const local = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  local.setUTCDate(local.getUTCDate() + days);
  return local.toISOString().slice(0, 10);
}
