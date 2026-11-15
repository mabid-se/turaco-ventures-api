import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional } from 'class-validator';
import { BANK_ACCOUNT_TEXT_LIMITS, MAX_BANK_ACCOUNTS } from '../vendor-bank-accounts.logic.js';

/**
 * One row of a `PUT` body. Only `id` and the four text fields are declared;
 * `bankName`, `accountNumber` and `accountTitle` are checked by
 * `vendor-bank-accounts.logic.ts`, so every problem comes back as one field
 * error in the standard shape.
 */
export class VendorBankAccountInputDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'An existing active account of this vendor; omit to add a new one',
  })
  id?: string;

  @ApiProperty({
    description: 'A bank or a wallet, trimmed, 1 to 100 characters',
    example: 'Meezan Bank',
    maxLength: BANK_ACCOUNT_TEXT_LIMITS.bankName,
  })
  bankName!: string;

  @ApiProperty({
    description:
      'Account number, IBAN or wallet mobile number; spaces and dashes are removed, then 6 to 34 letters or digits',
    example: 'PK36 MEZN 0001 2345 6789 0123',
  })
  accountNumber!: string;

  @ApiProperty({
    description: 'The name on the account, trimmed, 1 to 120 characters',
    example: 'Karim Baig',
    maxLength: BANK_ACCOUNT_TEXT_LIMITS.accountTitle,
  })
  accountTitle!: string;

  @ApiPropertyOptional({
    description: 'Trimmed, up to 100 characters',
    example: 'Skardu Main',
    maxLength: BANK_ACCOUNT_TEXT_LIMITS.branch,
  })
  branch?: string | null;

  @ApiPropertyOptional({
    description: 'Trimmed, up to 500 characters',
    example: 'Use for trip payments.',
    maxLength: BANK_ACCOUNT_TEXT_LIMITS.notes,
  })
  notes?: string | null;
}

/**
 * The whole list: "here is every account this vendor has". The row order is the
 * display order, and the first row is the default account.
 */
export class ReplaceVendorBankAccountsDto {
  @ApiProperty({
    type: [VendorBankAccountInputDto],
    description: `0 to ${String(MAX_BANK_ACCOUNTS)} rows; the order is the display order`,
    maxItems: MAX_BANK_ACCOUNTS,
    example: [
      {
        id: '3f1b2c3d-0000-4000-8000-000000000001',
        bankName: 'Meezan Bank',
        accountNumber: 'PK36 MEZN 0001 2345 6789 0123',
        accountTitle: 'Karim Baig',
        branch: 'Skardu Main',
        notes: null,
      },
      { bankName: 'JazzCash', accountNumber: '0300 1234567', accountTitle: 'Karim Baig' },
    ],
  })
  @IsOptional()
  @IsArray()
  bankAccounts?: VendorBankAccountInputDto[];
}
