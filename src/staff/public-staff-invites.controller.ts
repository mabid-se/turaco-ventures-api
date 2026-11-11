import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PUBLIC_FORM_THROTTLE } from '../public/leads/public-leads.controller.js';
import { AcceptStaffInviteResponseDto } from './dto/accept-staff-invite-response.dto.js';
import { AcceptStaffInviteDto } from './dto/accept-staff-invite.dto.js';
import { PublicStaffInviteResponseDto } from './dto/public-staff-invite-response.dto.js';
import { StaffInvitesService } from './staff-invites.service.js';

/**
 * Public on purpose: the person clicking the emailed link has no account yet.
 * The 32-byte token is the credential, and both routes are throttled.
 */
@ApiTags('Public Staff Invites')
@Controller('public/staff-invites')
export class PublicStaffInvitesController {
  constructor(private readonly invitesService: StaffInvitesService) {}

  @Get(':token')
  @ApiOperation({
    operationId: 'getPublicStaffInvite',
    summary: 'Check a staff invite link before the person sets a password',
  })
  @ApiOkResponse({
    description: 'The invite; `expired` is true once the link stopped working',
    type: PublicStaffInviteResponseDto,
  })
  @ApiNotFoundResponse({ description: 'This invite link is not valid' })
  @ApiTooManyRequestsResponse({ description: 'Too many requests' })
  check(@Param('token') token: string): Promise<PublicStaffInviteResponseDto> {
    return this.invitesService.check(token);
  }

  @Post(':token/accept')
  @Throttle(PUBLIC_FORM_THROTTLE)
  @ApiOperation({
    operationId: 'acceptStaffInvite',
    summary: 'Accept a staff invite: set a name and password; the invited role is granted',
  })
  @ApiCreatedResponse({
    description: 'Account created. The person signs in on the website afterwards.',
    type: AcceptStaffInviteResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid name or password (standard error shape)' })
  @ApiNotFoundResponse({ description: 'This invite link is not valid' })
  @ApiTooManyRequestsResponse({ description: 'More than five attempts per hour from this IP' })
  accept(
    @Param('token') token: string,
    @Body() dto: AcceptStaffInviteDto,
  ): Promise<AcceptStaffInviteResponseDto> {
    return this.invitesService.accept(token, dto);
  }
}
