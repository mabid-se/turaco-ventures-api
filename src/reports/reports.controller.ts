import { Controller, Get, Param, ParseUUIDPipe, Query, StreamableFile } from '@nestjs/common';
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
import { TripRunsReportDto, TripRunsReportQueryDto } from './dto/trip-runs-report.dto.js';
import { ReportsService } from './reports.service.js';
import { TripRunsReportService } from './trip-runs-report.service.js';

const BAD_RANGE =
  'from or to missing or not a real day, to before from, or more than 366 days apart';
const RANGE_RULE =
  'Runs starting from `from` to `to` (Pakistan days); a run counts with all its money.';

/** M6-05 trip summary and M6-06 range report (section 7: reports). */
@ApiTags('Admin Reports')
@Controller('admin')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly rangeReports: TripRunsReportService,
  ) {}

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

  @Get('reports/trip-runs')
  @RequirePermission('reports:read')
  @ApiOperation({
    operationId: 'getTripRunsReport',
    summary: `Every trip run in a date range with its money, the range totals and spending by category. ${RANGE_RULE}`,
  })
  @ApiOkResponse({ type: TripRunsReportDto })
  @ApiBadRequestResponse({ description: BAD_RANGE })
  tripRunsReport(@Query() query: TripRunsReportQueryDto): Promise<TripRunsReportDto> {
    return this.rangeReports.report(query);
  }

  @Get('reports/trip-runs.csv')
  @RequirePermission('reports:read')
  @ApiOperation({
    operationId: 'exportTripRunsReportCsv',
    summary: `The trip runs report as a CSV file for Excel, with a Total line. ${RANGE_RULE}`,
  })
  @ApiOkResponse({
    description: 'The CSV file, named like trip-runs-2027-01-01-to-2027-01-31.csv',
    content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: BAD_RANGE })
  async tripRunsReportCsv(
    @Query() query: TripRunsReportQueryDto,
    @CurrentUser() user: SessionUser,
  ): Promise<StreamableFile> {
    const file = await this.rangeReports.csv(query, user);
    return new StreamableFile(file.content, {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }
}
