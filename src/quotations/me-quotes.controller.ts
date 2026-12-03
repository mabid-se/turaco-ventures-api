import { Controller, Get, Param, ParseUUIDPipe, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { PageQueryDto } from '../common/http/page-query.dto.js';
import { MyQuoteDto, MyQuoteListDto } from './dto/my-quote.dto.js';
import { MeQuotesService } from './me-quotes.service.js';
import { QUOTE_NOT_FOUND_MESSAGE } from './public-quote.logic.js';
import { QuotationPdfService } from './quotation-pdf.service.js';

/** M5-01: the signed-in customer's own quotations; never another customer's. */
@ApiTags('Me')
@Controller('me/quotes')
@RequirePermission('quotations:read:own')
export class MeQuotesController {
  constructor(
    private readonly quotes: MeQuotesService,
    private readonly pdfs: QuotationPdfService,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'listMyQuotes', summary: 'My quotations, newest first' })
  @ApiOkResponse({ type: MyQuoteListDto })
  @ApiBadRequestResponse({ description: 'Invalid page or pageSize' })
  list(@CurrentUser() user: SessionUser, @Query() query: PageQueryDto): Promise<MyQuoteListDto> {
    return this.quotes.list(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ operationId: 'getMyQuote', summary: 'One of my quotations' })
  @ApiOkResponse({ type: MyQuoteDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: QUOTE_NOT_FOUND_MESSAGE })
  getOne(
    @CurrentUser() user: SessionUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<MyQuoteDto> {
    return this.quotes.findOne(user.id, id);
  }

  @Get(':id/pdf')
  @ApiOperation({ operationId: 'getMyQuotePdf', summary: 'Download the PDF of my quotation' })
  @ApiOkResponse({
    description: 'The PDF file, named like QT-2026-0001.pdf',
    content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: QUOTE_NOT_FOUND_MESSAGE })
  async download(
    @CurrentUser() user: SessionUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<StreamableFile> {
    const file = await this.pdfs.downloadForCustomer(id, user.id);
    return new StreamableFile(file.content, {
      type: 'application/pdf',
      disposition: `attachment; filename="${file.fileName}"`,
    });
  }
}
