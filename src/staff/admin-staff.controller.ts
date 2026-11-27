import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { ListStaffQueryDto } from './dto/list-staff-query.dto.js';
import { StaffListResponseDto, StaffMemberResponseDto } from './dto/staff-member-response.dto.js';
import { StaffOptionsResponseDto } from './dto/staff-option-response.dto.js';
import { UpdateStaffDto } from './dto/update-staff.dto.js';
import { StaffService } from './staff.service.js';

@ApiTags('Admin Staff')
@Controller('admin/staff')
export class AdminStaffController {
  constructor(private readonly staffService: StaffService) {}

  @Get()
  @RequirePermission('staff:read')
  @ApiOperation({
    operationId: 'listStaff',
    summary: 'List staff members (paginated, filterable by role, active flag and search)',
  })
  @ApiOkResponse({
    description: 'Staff members (customers are never listed)',
    type: StaffListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid query parameters (standard error shape)' })
  list(@Query() query: ListStaffQueryDto): Promise<StaffListResponseDto> {
    return this.staffService.findAll(query);
  }

  @Get('options')
  @RequirePermission('leads:assign')
  @ApiOperation({
    operationId: 'listStaffOptions',
    summary: 'Active sales, admin and super admin users, for assigning leads',
  })
  @ApiOkResponse({
    description: 'Every active assignable staff member (id, name, role), A to Z, not paged',
    type: StaffOptionsResponseDto,
  })
  listOptions(): Promise<StaffOptionsResponseDto> {
    return this.staffService.findOptions();
  }

  @Patch(':id')
  @RequirePermission('staff:update')
  @ApiOperation({
    operationId: 'updateStaff',
    summary: "Change a staff member's role and/or active flag",
  })
  @ApiOkResponse({ description: 'The updated staff member', type: StaffMemberResponseDto })
  @ApiBadRequestResponse({ description: 'Empty body, unknown role or a non-UUID id' })
  @ApiNotFoundResponse({ description: 'Staff member not found (unknown id or a customer)' })
  @ApiConflictResponse({ description: 'The change would lock the owner out' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateStaffDto,
    @CurrentUser() user: SessionUser,
  ): Promise<StaffMemberResponseDto> {
    return this.staffService.update(id, dto, user);
  }
}
