import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { ListVisitsQueryDto, VisitListDto } from './dto/visit-list.dto.js';
import { VisitsService } from './visits.service.js';

/** M7-08: read the visitor log (super admin and admin). */
@ApiTags('Admin Visits')
@Controller('admin/visits')
export class AdminVisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Get()
  @RequirePermission('visits:read')
  @ApiOperation({
    operationId: 'listVisits',
    summary:
      'Website visits, newest first, without bots unless `includeBots=true`. ' +
      '`from` and `to` are Pakistan days, both included; filters combine. Locations are approximate.',
  })
  @ApiOkResponse({ type: VisitListDto })
  @ApiBadRequestResponse({
    description: 'A bad day, to before from, an unknown visitor kind, a bad IP, or bad paging',
  })
  list(@Query() query: ListVisitsQueryDto): Promise<VisitListDto> {
    return this.visits.list(query);
  }
}
