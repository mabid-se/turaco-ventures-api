import { Controller, Get } from '@nestjs/common';
import {
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { ReceiptStampLinkDto } from './dto/receipt-stamp.dto.js';
import { ReceiptStampService, STAMP_NOT_FOUND_MESSAGE } from './receipt-stamp.service.js';

/** M9-11 AC-12: lets the owner check which signed stamp the receipts use. */
@ApiTags('Admin Payments')
@Controller('admin/receipt-stamp')
export class ReceiptStampController {
  constructor(private readonly stamps: ReceiptStampService) {}

  @Get()
  @RequirePermission('receipt-stamp:read')
  @ApiOperation({
    operationId: 'getReceiptStampLink',
    summary: 'A 5-minute link to the signed stamp on the receipts',
  })
  @ApiOkResponse({ type: ReceiptStampLinkDto })
  @ApiUnauthorizedResponse({ description: 'Not signed in' })
  @ApiForbiddenResponse({ description: 'Only the super admin and admins open the stamp' })
  @ApiNotFoundResponse({ description: STAMP_NOT_FOUND_MESSAGE })
  @ApiServiceUnavailableResponse({ description: 'File storage does not answer' })
  getLink(@CurrentUser() user: SessionUser): Promise<ReceiptStampLinkDto> {
    return this.stamps.link(user.id);
  }
}
