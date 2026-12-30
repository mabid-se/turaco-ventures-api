import { ApiProperty } from '@nestjs/swagger';

/** M9-11: a short-lived link to the owner's signed stamp. */
export class ReceiptStampLinkDto {
  @ApiProperty({
    description: 'Opens the file until `expiresAt`, for anyone who has the link',
    example: 'https://1a2b3c.r2.cloudflarestorage.com/turaco-private/stamp-b-signed.svg?X-Amz-…',
  })
  url!: string;

  @ApiProperty({ format: 'date-time', example: '2027-01-03T10:05:00.000Z' })
  expiresAt!: string;
}
