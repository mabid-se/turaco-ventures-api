import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { TRIP_RUN_NOT_FOUND_MESSAGE } from '../expenses/expenses.logic.js';
import { TripRunSummaryDto } from './dto/trip-run-summary.dto.js';
import { ReportsService } from './reports.service.js';

/** M6-05: a trip run's money (section 7: reports). */
@ApiTags('Admin Reports')
@Controller('admin')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('trip-runs/:id/summary')
  @RequirePermission('reports:read:trip')
  @ApiOperation({
    operationId: 'getTripRunSummary',
    summary:
      "A trip run's money: expected, received, balance due, spent by category and profit. " +
      'Operations sees only runs assigned to them, and no payment figures (they are null).',
  })
  @ApiOkResponse({ type: TripRunSummaryDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_RUN_NOT_FOUND_MESSAGE })
  tripRunSummary(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<TripRunSummaryDto> {
    return this.reports.tripRunSummary(id, user);
  }
}
