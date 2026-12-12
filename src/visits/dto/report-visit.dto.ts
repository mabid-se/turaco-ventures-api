import { ApiHideProperty, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmpty, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const TEXT_LIMIT = 200;

/**
 * M7-08: what the website reports once per visit. The API adds the IP, the
 * location, the user and the bot flag itself; it never takes them from here.
 */
export class ReportVisitDto {
  @ApiProperty({ format: 'uuid', description: 'The random id the browser keeps for this visit' })
  @IsUUID()
  visitId!: string;

  @ApiProperty({
    example: '/trips/hunza-valley',
    maxLength: 500,
    description: 'The first page, without its query string',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  path!: string;

  @ApiPropertyOptional({
    example: 'https://www.facebook.com',
    maxLength: TEXT_LIMIT,
    description: "The referring site's address only",
  })
  @IsOptional()
  @IsString()
  @MaxLength(TEXT_LIMIT)
  referrer?: string;

  @ApiPropertyOptional({ example: 'facebook', maxLength: TEXT_LIMIT })
  @IsOptional()
  @IsString()
  @MaxLength(TEXT_LIMIT)
  utmSource?: string;

  @ApiPropertyOptional({ example: 'paid', maxLength: TEXT_LIMIT })
  @IsOptional()
  @IsString()
  @MaxLength(TEXT_LIMIT)
  utmMedium?: string;

  @ApiPropertyOptional({ example: 'winter-hunza', maxLength: TEXT_LIMIT })
  @IsOptional()
  @IsString()
  @MaxLength(TEXT_LIMIT)
  utmCampaign?: string;

  /** AC-2: the user comes from the session cookie only; a sent id is refused. */
  @ApiHideProperty()
  @IsEmpty({ message: 'userId is not accepted; the signed-in user is read from the session' })
  userId?: never;
}
