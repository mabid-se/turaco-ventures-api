import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LeadRequestType } from '../../../generated/prisma/client.js';

export class LeadCreatedDto {
  @ApiProperty({ example: '3f2a1b4c-5d6e-4f7a-8b9c-0d1e2f3a4b5c' })
  leadId: string;

  @ApiProperty({ enum: LeadRequestType, example: LeadRequestType.trip })
  requestType: LeadRequestType;

  @ApiPropertyOptional({
    description:
      'Present when a quote request chose no hotels and no vehicles; they are optional add-ons.',
    example: 'This request does not include hotels or vehicles; they are optional add-ons.',
  })
  addOnNote?: string;
}

/** The minimal answer the website needs for its thank-you message. */
export class LeadCreatedResponseDto {
  @ApiProperty({ type: LeadCreatedDto })
  data: LeadCreatedDto;
}
