import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { ListRefusedRequestsQueryDto, RefusedRequestListDto } from './dto/refused-request.dto.js';
import { RefusalsService } from './refusals.service.js';

/** M7-09: requests the API refused (super admin and admin). */
@ApiTags('Admin IP Blocks')
@Controller('admin/refused-requests')
export class AdminRefusedRequestsController {
  constructor(private readonly refusals: RefusalsService) {}

  @Get()
  @RequirePermission('ip-blocks:read')
  @ApiOperation({
    operationId: 'listRefusedRequests',
    summary:
      'Requests answered 429 or refused by the spam check, newest first. ' +
      '`from` and `to` are Pakistan days, both included; filters combine.',
  })
  @ApiOkResponse({ type: RefusedRequestListDto })
  @ApiBadRequestResponse({
    description: 'A bad day, to before from, a bad IP, an unknown reason, or bad paging',
  })
  list(@Query() query: ListRefusedRequestsQueryDto): Promise<RefusedRequestListDto> {
    return this.refusals.list(query);
  }
}
