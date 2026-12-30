import { Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { ItemId } from '../common/readable-id/item-id.decorator.js';
import { LEAD_NOT_FOUND_MESSAGE } from '../leads/leads.logic.js';
import { AddedGoogleContactCardDto, GoogleContactCardDto } from './dto/google-contact.dto.js';
import {
  CONTACT_GONE_MESSAGE,
  GOOGLE_NOT_ANSWERING_MESSAGE,
  GOOGLE_NOT_SET_UP_MESSAGE,
} from './google-contacts.logic.js';
import { GoogleContactsService } from './google-contacts.service.js';

const UNAVAILABLE = `${GOOGLE_NOT_ANSWERING_MESSAGE}, or ${GOOGLE_NOT_SET_UP_MESSAGE}`;

@ApiTags('Admin Leads')
@Controller('admin/leads/:id/google-contact')
export class GoogleContactsController {
  constructor(private readonly contacts: GoogleContactsService) {}

  @Get()
  @RequirePermission('google-contacts:read')
  @ApiOperation({
    operationId: 'getLeadGoogleContact',
    summary: "The lead's contact card, read from Google now",
  })
  @ApiOkResponse({ type: GoogleContactCardDto })
  @ApiNotFoundResponse({ description: LEAD_NOT_FOUND_MESSAGE })
  @ApiServiceUnavailableResponse({ description: GOOGLE_NOT_ANSWERING_MESSAGE })
  findOne(
    @ItemId('lead') id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<GoogleContactCardDto> {
    return this.contacts.findCard(id, user);
  }

  @Post()
  @HttpCode(200)
  @RequirePermission('google-contacts:update')
  @ApiOperation({
    operationId: 'addLeadToGoogleContacts',
    summary: 'Add the lead to Google Contacts, or show the contact that has its phone',
  })
  @ApiOkResponse({ type: AddedGoogleContactCardDto })
  @ApiNotFoundResponse({ description: LEAD_NOT_FOUND_MESSAGE })
  @ApiServiceUnavailableResponse({ description: UNAVAILABLE })
  add(
    @ItemId('lead') id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<AddedGoogleContactCardDto> {
    return this.contacts.add(id, user);
  }

  @Patch()
  @RequirePermission('google-contacts:update')
  @ApiOperation({
    operationId: 'updateLeadGoogleContact',
    summary: "Give the contact the lead's name, and add its new phone or email",
  })
  @ApiOkResponse({ type: GoogleContactCardDto })
  @ApiNotFoundResponse({ description: LEAD_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: CONTACT_GONE_MESSAGE })
  @ApiServiceUnavailableResponse({ description: UNAVAILABLE })
  update(
    @ItemId('lead') id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<GoogleContactCardDto> {
    return this.contacts.update(id, user);
  }
}
