import { Body, Controller, Ip, Post, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OptionalCustomerGuard, SignedInCustomerId } from '../../auth/optional-customer.guard.js';
import { CreateContactRequestDto } from './dto/create-contact-request.dto.js';
import { CreateQuoteRequestDto } from './dto/create-quote-request.dto.js';
import { LeadCreatedResponseDto } from './dto/lead-created-response.dto.js';
import { PublicLeadsService } from './public-leads.service.js';

/** Public forms get five submissions per IP per hour (owner decision). */
export const PUBLIC_FORM_THROTTLE = { default: { limit: 5, ttl: 3_600_000 } } as const;

@ApiTags('Public Leads')
@Controller('public')
export class PublicLeadsController {
  constructor(private readonly publicLeadsService: PublicLeadsService) {}

  @Post('quote-requests')
  @Throttle(PUBLIC_FORM_THROTTLE)
  @UseGuards(OptionalCustomerGuard)
  @ApiOperation({
    operationId: 'createPublicQuoteRequest',
    summary: 'Create a website lead from a trip, hotel or transport quote request',
  })
  @ApiCreatedResponse({
    description: 'Lead created (or the first response retried)',
    type: LeadCreatedResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid request or failed Turnstile check' })
  @ApiConflictResponse({ description: 'An open duplicate quote request already exists' })
  @ApiTooManyRequestsResponse({ description: 'More than five submissions per hour from this IP' })
  createQuoteRequest(
    @Body() dto: CreateQuoteRequestDto,
    @Ip() ip: string,
    @SignedInCustomerId() customerId: string | null,
  ): Promise<LeadCreatedResponseDto> {
    return this.publicLeadsService.createQuoteRequest(dto, ip, customerId);
  }

  @Post('contact')
  @Throttle(PUBLIC_FORM_THROTTLE)
  @UseGuards(OptionalCustomerGuard)
  @ApiOperation({
    operationId: 'createPublicContactLead',
    summary: 'Create a website lead from the contact form',
  })
  @ApiCreatedResponse({ description: 'Contact lead created', type: LeadCreatedResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid request or failed Turnstile check' })
  @ApiTooManyRequestsResponse({ description: 'More than five submissions per hour from this IP' })
  createContact(
    @Body() dto: CreateContactRequestDto,
    @Ip() ip: string,
    @SignedInCustomerId() customerId: string | null,
  ): Promise<LeadCreatedResponseDto> {
    return this.publicLeadsService.createContact(dto, ip, customerId);
  }
}
