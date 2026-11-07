import { BadRequestException, Injectable } from '@nestjs/common';
import type { LeadRuleIssue, LeadRequestTypeValue } from './public-leads.logic.js';
import { PrismaService } from '../../prisma/prisma.service.js';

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

/** Only published, non-archived content may be chosen from the public forms. */
@Injectable()
export class LeadReferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async validate(input: LeadReferenceInput): Promise<ValidatedLeadReferences> {
    const issues = [
      ...(await this.findTripIssues(input)),
      ...(await this.findDestinationIssues(input)),
      ...(await this.findHotelIssues(input.hotels)),
      ...(await this.findVehicleIssues(input.vehicles)),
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

  private async findTripIssues(input: LeadReferenceInput): Promise<LeadRuleIssue[]> {
    const issues: LeadRuleIssue[] = [];

    if (input.tripId === null) {
      return issues;
    }

    const trip = await this.prisma.trip.findFirst({
      where: { id: input.tripId, isPublished: true, deletedAt: null },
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
          status: 'scheduled',
          deletedAt: null,
        },
        select: { id: true },
      });

      if (departure === null) {
        issues.push({ field: 'departureId', message: 'Departure is not available' });
      }
    }

    return issues;
  }

  private async findDestinationIssues(input: LeadReferenceInput): Promise<LeadRuleIssue[]> {
    if (input.destinationId === null) {
      return [];
    }

    const destination = await this.prisma.destination.findFirst({
      where: { id: input.destinationId, isPublished: true, deletedAt: null },
      select: { id: true },
    });

    if (destination === null) {
      return [{ field: 'destinationId', message: 'Destination is not available' }];
    }

    return [];
  }

  private async findHotelIssues(hotels: readonly HotelChoiceInput[]): Promise<LeadRuleIssue[]> {
    if (hotels.length === 0) {
      return [];
    }

    const hotelIds = [...new Set(hotels.map((item) => item.hotelId))];
    const published = await this.prisma.hotel.findMany({
      where: {
        id: { in: hotelIds },
        isPublished: true,
        deletedAt: null,
        destination: { isPublished: true, deletedAt: null },
      },
      select: { id: true },
    });
    const publishedIds = new Set(published.map((hotel) => hotel.id));

    const issues: LeadRuleIssue[] = [];
    hotels.forEach((item, index) => {
      if (!publishedIds.has(item.hotelId)) {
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
  ): Promise<LeadRuleIssue[]> {
    if (vehicles.length === 0) {
      return [];
    }

    const vehicleIds = [...new Set(vehicles.map((item) => item.vehicleId))];
    const published = await this.prisma.vehicle.findMany({
      where: { id: { in: vehicleIds }, isPublished: true, deletedAt: null },
      select: { id: true },
    });
    const publishedIds = new Set(published.map((vehicle) => vehicle.id));

    const issues: LeadRuleIssue[] = [];
    vehicles.forEach((item, index) => {
      if (!publishedIds.has(item.vehicleId)) {
        issues.push({ field: `vehicles.${index}.vehicleId`, message: 'Vehicle is not available' });
      }
    });

    return issues;
  }
}
