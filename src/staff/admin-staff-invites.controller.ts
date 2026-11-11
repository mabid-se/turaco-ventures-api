import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { CreateStaffInviteDto } from './dto/create-staff-invite.dto.js';
import { CreatedStaffInviteResponseDto } from './dto/created-staff-invite-response.dto.js';
import { ListStaffInvitesQueryDto } from './dto/list-staff-invites-query.dto.js';
import { StaffInviteListResponseDto } from './dto/staff-invite-response.dto.js';
import { StaffInvitesService } from './staff-invites.service.js';

@ApiTags('Admin Staff')
@Controller('admin/staff/invites')
export class AdminStaffInvitesController {
  constructor(private readonly invitesService: StaffInvitesService) {}

  @Get()
  @RequirePermission('staff:read')
  @ApiOperation({
    operationId: 'listStaffInvites',
    summary: 'List outstanding staff invites (pending and expired, newest first)',
  })
  @ApiOkResponse({
    description: 'Outstanding invites; the token and link are never returned',
    type: StaffInviteListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid query parameters (standard error shape)' })
  list(@Query() query: ListStaffInvitesQueryDto): Promise<StaffInviteListResponseDto> {
    return this.invitesService.findAll(query);
  }

  @Post()
  @RequirePermission('staff:create')
  @ApiOperation({
    operationId: 'createStaffInvite',
    summary: 'Invite a staff member by email and role',
  })
  @ApiCreatedResponse({
    description: 'Invite created and email sent; `inviteUrl` is shown only here',
    type: CreatedStaffInviteResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid email, or a role that is not a staff role' })
  @ApiConflictResponse({ description: 'An account with this email already exists' })
  create(
    @Body() dto: CreateStaffInviteDto,
    @CurrentUser() user: SessionUser,
  ): Promise<CreatedStaffInviteResponseDto> {
    return this.invitesService.create(dto, user);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('staff:delete')
  @ApiOperation({
    operationId: 'cancelStaffInvite',
    summary: 'Cancel an outstanding invite (the row is kept, the link stops working)',
  })
  @ApiNoContentResponse({ description: 'Invite cancelled (or already cancelled)' })
  @ApiNotFoundResponse({ description: 'Invite not found' })
  @ApiConflictResponse({ description: 'This invite was already accepted' })
  cancel(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<void> {
    return this.invitesService.cancel(id, user);
  }
}
