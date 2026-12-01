import { Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { QuotationShareLinkDto } from './dto/quotation-share-link.dto.js';
import { QuotationShareService } from './quotation-share.service.js';
import { QUOTATION_NOT_FOUND_MESSAGE } from './quotations.logic.js';

/**
 * M4-06: the share link, kept out of AdminQuotationsController so that file
 * stays inside its size limit. Same path prefix; the roles that change quotations.
 */
@ApiTags('Admin Quotations')
@Controller('admin/quotations')
export class QuotationShareController {
  constructor(private readonly shares: QuotationShareService) {}

  @Post(':id/share-link')
  @RequirePermission('quotations:update')
  @ApiOperation({
    operationId: 'createQuotationShareLink',
    summary: 'Create a public link to the quotation; any earlier link stops working',
  })
  @ApiCreatedResponse({ type: QuotationShareLinkDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: QUOTATION_NOT_FOUND_MESSAGE })
  create(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<QuotationShareLinkDto> {
    return this.shares.createLink(id, user);
  }
}
