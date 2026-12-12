import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ReportVisitDto } from './dto/report-visit.dto.js';
import { VisitsService } from './visits.service.js';

/** AC-8: at most 30 reports a minute from one address. */
export const VISIT_REPORT_THROTTLE = { default: { limit: 30, ttl: 60_000 } } as const;

/** M7-08: the website reports each new visit once. Public and throttled. */
@ApiTags('Public Visits')
@Controller('public/visits')
export class PublicVisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Post()
  @HttpCode(204)
  @Throttle(VISIT_REPORT_THROTTLE)
  @ApiOperation({
    operationId: 'reportVisit',
    summary:
      'Report a new visit. The API reads the IP, location, signed-in user and bot flag itself; ' +
      'a repeated visit id is ignored.',
  })
  @ApiNoContentResponse({ description: 'Saved, or already saved for this visit id' })
  @ApiBadRequestResponse({
    description: 'A bad visit id, a missing first page, a field too long, or a userId',
  })
  @ApiTooManyRequestsResponse({ description: 'More than 30 reports in a minute' })
  report(@Body() dto: ReportVisitDto, @Req() req: Request): Promise<void> {
    return this.visits.report(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      headers: req.headers,
    });
  }
}
