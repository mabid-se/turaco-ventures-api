import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { PageQueryDto } from '../common/http/page-query.dto.js';
import { ItineraryListDto } from './dto/itinerary.dto.js';
import { MeItinerariesService } from './me-itineraries.service.js';

/** M5-02: the day-by-day plan of the signed-in customer's booked trips. */
@ApiTags('Me')
@Controller('me/itineraries')
export class MeItinerariesController {
  constructor(private readonly itineraries: MeItinerariesService) {}

  @Get()
  @RequirePermission('itineraries:read:own')
  @ApiOperation({
    operationId: 'listMyItineraries',
    summary: 'Day-by-day plans of my booked trips (accepted quotations with a trip)',
  })
  @ApiOkResponse({ type: ItineraryListDto })
  @ApiBadRequestResponse({ description: 'Invalid page or pageSize' })
  list(@CurrentUser() user: SessionUser, @Query() query: PageQueryDto): Promise<ItineraryListDto> {
    return this.itineraries.list(user.id, query);
  }
}
