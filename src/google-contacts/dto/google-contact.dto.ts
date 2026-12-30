import { ApiProperty } from '@nestjs/swagger';
import { DIFFERENCE_FIELDS, type Difference } from '../google-contacts.logic.js';

const CARD_STATUSES = ['off', 'not_added', 'saved'] as const;

export class GoogleContactDto {
  @ApiProperty({ type: String, nullable: true, example: 'Ayesha Khan' })
  name!: string | null;

  @ApiProperty({ type: [String], example: ['0300 1234567'], description: 'As typed in Google' })
  phones!: string[];

  @ApiProperty({ type: [String], example: ['ayesha@example.com'] })
  emails!: string[];
}

export class GoogleContactDifferenceDto {
  @ApiProperty({ enum: DIFFERENCE_FIELDS, enumName: 'GoogleContactField', example: 'email' })
  field!: Difference['field'];

  @ApiProperty({ example: 'ayesha@new.com' })
  leadValue!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'ayesha@old.com',
    description: 'Several phones or emails are separated by a comma; null when Google has none',
  })
  googleValue!: string | null;
}

export class GoogleContactCardDto {
  @ApiProperty({
    enum: CARD_STATUSES,
    enumName: 'GoogleContactStatus',
    example: 'saved',
    description: '`off`: Google Contacts is not set up, so hide the button',
  })
  status!: (typeof CARD_STATUSES)[number];

  @ApiProperty({ type: GoogleContactDto, nullable: true, description: 'Only when `saved`' })
  contact!: GoogleContactDto | null;

  @ApiProperty({ type: [GoogleContactDifferenceDto] })
  differences!: GoogleContactDifferenceDto[];

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'https://contacts.google.com/person/c123',
    description: 'Super admin only; null for everyone else',
  })
  openUrl!: string | null;
}

export class AddedGoogleContactCardDto extends GoogleContactCardDto {
  @ApiProperty({ example: true, description: 'false when the contact was already in Google' })
  added!: boolean;
}
