import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { DashboardInsightsService } from './dashboard-insights.service.js';
import { DashboardService } from './dashboard.service.js';
import { AdminDashboardResponseDto } from './dto/admin-dashboard-response.dto.js';
import { DashboardInsightsQueryDto } from './dto/dashboard-insights-query.dto.js';
import { DashboardInsightsResponseDto } from './dto/dashboard-insights-response.dto.js';

/** Counts for the staff dashboard; the lead numbers follow the caller's scope. */
@ApiTags('Admin dashboard')
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly insightsService: DashboardInsightsService,
  ) {}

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

  /** Lead access only: sales get their own numbers, admins everyone's (M4-08). */
  @Get('insights')
  @RequirePermission('leads:read')
  @ApiOperation({
    operationId: 'getAdminDashboardInsights',
    summary:
      'Lead insights for a period: per person and team, by month, trip, source and city, with highlights',
  })
  @ApiOkResponse({ description: 'The insights', type: DashboardInsightsResponseDto })
  @ApiBadRequestResponse({ description: 'A bad or too long period' })
  getInsights(
    @CurrentUser() user: SessionUser,
    @Query() query: DashboardInsightsQueryDto,
  ): Promise<DashboardInsightsResponseDto> {
    return this.insightsService.getInsights(user, query);
  }
}
