import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { DashboardService } from './dashboard.service.js';
import { AdminDashboardResponseDto } from './dto/admin-dashboard-response.dto.js';

/** Counts for the staff dashboard; the lead count follows the caller's scope. */
@ApiTags('Admin dashboard')
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @RequirePermission('dashboard:read')
  @ApiOperation({
    operationId: 'getAdminDashboard',
    summary: 'Counts for the admin dashboard: new leads, open quotations, upcoming trip runs',
  })
  @ApiOkResponse({ description: 'The dashboard counts', type: AdminDashboardResponseDto })
  getDashboard(@CurrentUser() user: SessionUser): Promise<AdminDashboardResponseDto> {
    return this.dashboardService.getCounts(user);
  }
}
