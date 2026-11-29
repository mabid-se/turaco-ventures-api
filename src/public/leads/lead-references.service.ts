import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { LeadRequestTypeValue, LeadRuleIssue } from './public-leads.logic.js';

export type HotelChoiceInput = {
  hotelId: string;
  roomTypeId?: string | null;
  rooms?: number | null;
};

export type VehicleChoiceInput = {
  vehicleId: string;
  vehicles?: number | null;
};

export type LeadReferenceInput = {
  requestType: LeadRequestTypeValue;
  tripId: string | null;
  departureId: string | null;
  destinationId: string | null;
  hotels: readonly HotelChoiceInput[];
  vehicles: readonly VehicleChoiceInput[];
};

export type ValidatedHotelChoice = {
  hotelId: string;
  roomTypeId: string | null;
  rooms: number | null;
};

export type ValidatedVehicleChoice = {
  vehicleId: string;
  vehicles: number | null;
};

export type ValidatedLeadReferences = {
  tripId: string | null;
  destinationId: string | null;
  hotelItems: ValidatedHotelChoice[];
  vehicleItems: ValidatedVehicleChoice[];
};

export type LeadReferenceOptions = {
  /**
   * True for the public forms: only published content and scheduled departures.
   * Staff (M4-01 Q2 B) may choose anything that is not archived.
   */
  publishedOnly: boolean;
};

const PUBLIC_FORMS: LeadReferenceOptions = { publishedOnly: true };

/** Only non-archived content may be chosen; the public forms also need it published. */
@Injectable()
export class LeadReferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async validate(
    input: LeadReferenceInput,
    options: LeadReferenceOptions = PUBLIC_FORMS,
  ): Promise<ValidatedLeadReferences> {
    const published: { isPublished?: true } = options.publishedOnly ? { isPublished: true } : {};
    const issues = [
      ...(await this.findTripIssues(input, options)),
      ...(await this.findDestinationIssues(input, published)),
      ...(await this.findHotelIssues(input.hotels, published)),
      ...(await this.findVehicleIssues(input.vehicles, published)),
    ];

    if (issues.length > 0) {
      throw new BadRequestException({ message: 'Validation failed', errors: issues });
    }

    return {
      tripId: input.tripId,
      destinationId: input.destinationId,
      hotelItems: input.hotels.map((item) => ({
        hotelId: item.hotelId,
        roomTypeId: item.roomTypeId ?? null,
        rooms: item.rooms ?? null,
      })),
      vehicleItems: input.vehicles.map((item) => ({
        vehicleId: item.vehicleId,
        vehicles: item.vehicles ?? null,
      })),
    };
  }

  private async findTripIssues(
    input: LeadReferenceInput,
    options: LeadReferenceOptions,
  ): Promise<LeadRuleIssue[]> {
    const issues: LeadRuleIssue[] = [];

    if (input.tripId === null) {
      return issues;
    }

    const trip = await this.prisma.trip.findFirst({
      where: {
        id: input.tripId,
        deletedAt: null,
        ...(options.publishedOnly ? { isPublished: true } : {}),
      },
      select: { id: true },
    });

    if (trip === null) {
      issues.push({ field: 'tripId', message: 'Trip is not available' });
    }

    if (input.departureId !== null) {
      const departure = await this.prisma.departure.findFirst({
        where: {
          id: input.departureId,
          tripId: input.tripId,
          deletedAt: null,
          ...(options.publishedOnly ? { status: 'scheduled' as const } : {}),
        },
        select: { id: true },
      });

      if (departure === null) {
        issues.push({ field: 'departureId', message: 'Departure is not available' });
      }
    }

    return issues;
  }

  private async findDestinationIssues(
    input: LeadReferenceInput,
    published: { isPublished?: true },
  ): Promise<LeadRuleIssue[]> {
    if (input.destinationId === null) {
      return [];
    }

    const destination = await this.prisma.destination.findFirst({
      where: { id: input.destinationId, deletedAt: null, ...published },
      select: { id: true },
    });

    if (destination === null) {
      return [{ field: 'destinationId', message: 'Destination is not available' }];
    }

    return [];
  }

  private async findHotelIssues(
    hotels: readonly HotelChoiceInput[],
    published: { isPublished?: true },
  ): Promise<LeadRuleIssue[]> {
    if (hotels.length === 0) {
      return [];
    }

    const hotelIds = [...new Set(hotels.map((item) => item.hotelId))];
    const found = await this.prisma.hotel.findMany({
      where: {
        id: { in: hotelIds },
        deletedAt: null,
        ...published,
        destination: { deletedAt: null, ...published },
      },
      select: { id: true },
    });
    const foundIds = new Set(found.map((hotel) => hotel.id));

    const issues: LeadRuleIssue[] = [];
    hotels.forEach((item, index) => {
      if (!foundIds.has(item.hotelId)) {
        issues.push({ field: `hotels.${index}.hotelId`, message: 'Hotel is not available' });
      }
    });

    const roomChecks = hotels
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.roomTypeId !== undefined && item.roomTypeId !== null);

    if (roomChecks.length > 0) {
      const roomTypes = await this.prisma.hotelRoomType.findMany({
        where: {
          id: { in: roomChecks.map(({ item }) => item.roomTypeId as string) },
          hotelId: { in: hotelIds },
          deletedAt: null,
        },
        select: { id: true, hotelId: true },
      });
      const roomPairs = new Set(roomTypes.map((room) => `${room.hotelId}:${room.id}`));

      roomChecks.forEach(({ item, index }) => {
        if (!roomPairs.has(`${item.hotelId}:${item.roomTypeId ?? ''}`)) {
          issues.push({
            field: `hotels.${index}.roomTypeId`,
            message: 'Room type is not available for this hotel',
          });
        }
      });
    }

    return issues;
  }

  private async findVehicleIssues(
    vehicles: readonly VehicleChoiceInput[],
    published: { isPublished?: true },
  ): Promise<LeadRuleIssue[]> {
    if (vehicles.length === 0) {
      return [];
    }

    const vehicleIds = [...new Set(vehicles.map((item) => item.vehicleId))];
    const found = await this.prisma.vehicle.findMany({
      where: { id: { in: vehicleIds }, deletedAt: null, ...published },
      select: { id: true },
    });
    const foundIds = new Set(found.map((vehicle) => vehicle.id));

    const issues: LeadRuleIssue[] = [];
    vehicles.forEach((item, index) => {
      if (!foundIds.has(item.vehicleId)) {
        issues.push({ field: `vehicles.${index}.vehicleId`, message: 'Vehicle is not available' });
      }
    });

    return issues;
  }
}
