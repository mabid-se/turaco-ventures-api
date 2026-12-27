import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { TripQuotationPlanDto } from '../quotations/dto/quotation-plan.dto.js';
import { planFromTrip } from '../quotations/quotation-plan.logic.js';
import { DAY_ORDER, DAY_SELECT, INCLUSION_ORDER, INCLUSION_SELECT } from './trip-content.mapper.js';
import { TRIP_NOT_FOUND_MESSAGE } from './trips.logic.js';

/** M9-10 AC-2: a trip's content as the start of a quotation plan. Read only. */
@Injectable()
export class TripQuotationPlanService {
  constructor(private readonly prisma: PrismaService) {}

  async find(tripId: string): Promise<TripQuotationPlanDto> {
    const trip = await this.prisma.trip.findFirst({
      where: { id: tripId, deletedAt: null },
      select: {
        title: true,
        departureCities: true,
        days: { select: DAY_SELECT, orderBy: [...DAY_ORDER] },
        inclusions: { select: INCLUSION_SELECT, orderBy: [...INCLUSION_ORDER] },
      },
    });
    if (trip === null) throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
    return planFromTrip(trip);
  }
}
