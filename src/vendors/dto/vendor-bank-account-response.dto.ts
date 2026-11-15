import { ApiProperty } from '@nestjs/swagger';

/** One place a vendor is paid, with the account number exactly as saved. */
export class VendorBankAccountDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Meezan Bank' })
  bankName!: string;

  @ApiProperty({ example: 'PK36MEZN0001234567890123' })
  accountNumber!: string;

  @ApiProperty({ example: 'Karim Baig' })
  accountTitle!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Skardu Main' })
  branch!: string | null;

  @ApiProperty({ type: String, nullable: true, example: null })
  notes!: string | null;
}

/** The list is short (10 at most), so it has no pagination. */
export class VendorBankAccountListResponseDto {
  @ApiProperty({ type: [VendorBankAccountDto] })
  data!: VendorBankAccountDto[];
}
