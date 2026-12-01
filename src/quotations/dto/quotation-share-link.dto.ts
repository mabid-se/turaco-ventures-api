import { ApiProperty } from '@nestjs/swagger';

/** M4-06: the new public link; any earlier link stops working. */
export class QuotationShareLinkDto {
  @ApiProperty({
    example: 'https://turacoventures.vercel.app/q/3q2Y5x0mWkzv1pQ8rT6uYb9cN4dE7fG2hJ5kL8mN0pQ',
  })
  shareUrl!: string;
}
