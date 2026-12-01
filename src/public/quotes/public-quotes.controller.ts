import { Controller, Get, Header, Param } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { QUOTE_NOT_FOUND_MESSAGE } from '../../quotations/public-quote.logic.js';
import { PublicQuoteDto } from './dto/public-quote-response.dto.js';
import { PublicQuotesService } from './public-quotes.service.js';

/**
 * Public on purpose: the customer opens the link without an account. The
 * 32-byte token is the credential; the default throttle limit applies.
 */
@ApiTags('Public Quotes')
@Controller('public/quotes')
export class PublicQuotesController {
  constructor(private readonly quotes: PublicQuotesService) {}

  @Get(':token')
  // AC-9: a replaced link must not live on in a browser or proxy cache.
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'getPublicQuote',
    summary: 'Read a shared quotation by its link (customer-facing data only)',
  })
  @ApiOkResponse({ type: PublicQuoteDto })
  @ApiNotFoundResponse({ description: QUOTE_NOT_FOUND_MESSAGE })
  @ApiTooManyRequestsResponse({ description: 'Too many requests' })
  read(@Param('token') token: string): Promise<PublicQuoteDto> {
    return this.quotes.findByToken(token);
  }
}
