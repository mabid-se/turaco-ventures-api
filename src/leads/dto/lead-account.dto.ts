import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class LinkLeadUserDto {
  @ApiProperty({ format: 'uuid', description: 'The customer account to link (from the matches)' })
  @IsUUID()
  userId!: string;
}

export class LeadAccountMatchDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;

  @ApiProperty({ example: 'ayesha@example.com' })
  email!: string;

  @ApiProperty({ type: String, nullable: true, example: '+923001112233' })
  phone!: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'Photo URL, if any' })
  image!: string | null;

  @ApiProperty({
    enum: ['phone', 'email'],
    isArray: true,
    description: 'What matches the lead: phone, email or both',
    example: ['phone'],
  })
  matchedOn!: Array<'phone' | 'email'>;

  @ApiProperty({ example: '2026-11-12T10:05:00.000Z' })
  createdAt!: string;
}

export class LeadAccountMatchListDto {
  @ApiProperty({ type: [LeadAccountMatchDto], description: 'Best match first, at most 10' })
  data!: LeadAccountMatchDto[];
}
