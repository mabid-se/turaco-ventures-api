import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { lockActiveTrip } from '../trips/trip-lock.js';
import { TRIP_NOT_FOUND_MESSAGE } from '../trips/trips.logic.js';
import type { ReplaceCompanyPricesDto } from './dto/trip-cost-input.dto.js';
import type { CompanyPriceListDto } from './dto/trip-cost-response.dto.js';
import { COMPANY_PRICES_ARGS, toCompanyPrices } from './trip-cost.mapper.js';

/** Other companies' prices for a trip (M9-01 AC-8): one list, saved whole. */
@Injectable()
export class CompanyPricesService {
  private readonly logger = new Logger(CompanyPricesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async replace(
    tripId: string,
    dto: ReplaceCompanyPricesDto,
    actor: SessionUser,
  ): Promise<CompanyPriceListDto> {
    const rows = await this.prisma.$transaction(async (tx) => {
      if ((await lockActiveTrip(tx, tripId)) === null) {
        throw new NotFoundException(TRIP_NOT_FOUND_MESSAGE);
      }
      await tx.tripCompanyPrice.deleteMany({ where: { tripId } });
      await tx.tripCompanyPrice.createMany({
        data: dto.companies.map(({ name, price, city, note }, position) => ({
          tripId,
          position,
          name,
          price,
          city,
          note,
        })),
      });
      return tx.tripCompanyPrice.findMany({ where: { tripId }, ...COMPANY_PRICES_ARGS });
    });
    this.logger.log(`Company prices replaced tripId=${tripId} by=${actor.id}`);
    return toCompanyPrices(rows);
  }
}
