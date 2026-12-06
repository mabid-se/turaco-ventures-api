import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { AuditService } from './audit.service.js';
import { AuditLogListDto, ListAuditLogQueryDto } from './dto/audit-log.dto.js';

/** M7-01: read the audit log (super admin and admin). */
@ApiTags('Admin Audit Log')
@Controller('admin/audit-log')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequirePermission('audit-log:read')
  @ApiOperation({
    operationId: 'listAuditLog',
    summary:
      'Who changed roles, payments, expenses and quotation status, newest first. ' +
      '`from` and `to` are Pakistan days, both included; filters combine.',
  })
  @ApiOkResponse({ type: AuditLogListDto })
  @ApiBadRequestResponse({
    description: 'Unknown entity, a non-UUID id, a bad day, to before from, or bad paging',
  })
  list(@Query() query: ListAuditLogQueryDto): Promise<AuditLogListDto> {
    return this.audit.list(query);
  }
}
