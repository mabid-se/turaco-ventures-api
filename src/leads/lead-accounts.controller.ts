import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import {
  ACCOUNT_DOES_NOT_MATCH_MESSAGE,
  CUSTOMER_NOT_FOUND_MESSAGE,
  LEAD_LINKED_ELSEWHERE_MESSAGE,
} from './account-match.logic.js';
import { LeadAccountMatchListDto, LinkLeadUserDto } from './dto/lead-account.dto.js';
import { LeadDetailResponseDto } from './dto/lead-detail-response.dto.js';
import { LeadAccountsService } from './lead-accounts.service.js';
import { LEAD_NOT_FOUND_MESSAGE } from './leads.logic.js';

/** M5-06: match a lead to a customer account and link it (kept out of AdminLeadsController). */
@ApiTags('Admin Leads')
@Controller('admin/leads')
export class LeadAccountsController {
  constructor(private readonly accounts: LeadAccountsService) {}

  @Get(':id/account-matches')
  @RequirePermission('leads:read')
  @ApiOperation({
    operationId: 'listLeadAccountMatches',
    summary: "Active customer accounts whose phone or email matches the lead's",
  })
  @ApiOkResponse({ type: LeadAccountMatchListDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: LEAD_NOT_FOUND_MESSAGE })
  listMatches(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<LeadAccountMatchListDto> {
    return this.accounts.findMatches(id, user);
  }

  @Post(':id/link-user')
  @HttpCode(200)
  @RequirePermission('leads:update')
  @ApiOperation({
    operationId: 'linkLeadToUser',
    summary: 'Link the lead and its quotations to a matching customer account',
  })
  @ApiOkResponse({ description: 'The lead, now with its account', type: LeadDetailResponseDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id or userId' })
  @ApiNotFoundResponse({
    description: `${LEAD_NOT_FOUND_MESSAGE} or ${CUSTOMER_NOT_FOUND_MESSAGE}`,
  })
  @ApiConflictResponse({ description: LEAD_LINKED_ELSEWHERE_MESSAGE })
  @ApiUnprocessableEntityResponse({ description: ACCOUNT_DOES_NOT_MATCH_MESSAGE })
  link(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: LinkLeadUserDto,
    @CurrentUser() user: SessionUser,
  ): Promise<LeadDetailResponseDto> {
    return this.accounts.link(id, dto.userId, user);
  }
}
