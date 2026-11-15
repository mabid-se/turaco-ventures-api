import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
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
import { ReplaceVendorBankAccountsDto } from './dto/replace-vendor-bank-accounts.dto.js';
import { VendorBankAccountListResponseDto } from './dto/vendor-bank-account-response.dto.js';
import { VendorBankAccountsService } from './vendor-bank-accounts.service.js';
import { VENDOR_NOT_FOUND_MESSAGE } from './vendors.logic.js';

/**
 * Bank accounts sit on their own routes, not inside the vendor detail, so the
 * guard alone decides who sees them: read for super admin, operations and
 * accounts, change for super admin and accounts only.
 */
@ApiTags('Admin Vendors')
@Controller('admin/vendors')
export class AdminVendorBankAccountsController {
  constructor(private readonly bankAccountsService: VendorBankAccountsService) {}

  @Get(':id/bank-accounts')
  @RequirePermission('vendor-bank-accounts:read')
  @ApiOperation({
    operationId: 'listVendorBankAccounts',
    summary: 'List where a vendor is paid, in display order',
  })
  @ApiOkResponse({
    description: 'Active accounts in their saved order; the first one is the default',
    type: VendorBankAccountListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: VENDOR_NOT_FOUND_MESSAGE })
  list(@Param('id', new ParseUUIDPipe()) id: string): Promise<VendorBankAccountListResponseDto> {
    return this.bankAccountsService.list(id);
  }

  @Put(':id/bank-accounts')
  @RequirePermission('vendor-bank-accounts:update')
  @ApiOperation({
    operationId: 'replaceVendorBankAccounts',
    summary: 'Replace the whole bank account list for a vendor',
  })
  @ApiOkResponse({
    description: 'The list as saved, in the order it was sent',
    type: VendorBankAccountListResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Missing fields, more than 10 rows, a bad number or an id from another vendor',
  })
  @ApiNotFoundResponse({ description: VENDOR_NOT_FOUND_MESSAGE })
  replace(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceVendorBankAccountsDto,
    @CurrentUser() user: SessionUser,
  ): Promise<VendorBankAccountListResponseDto> {
    return this.bankAccountsService.replace(id, dto, user);
  }
}
