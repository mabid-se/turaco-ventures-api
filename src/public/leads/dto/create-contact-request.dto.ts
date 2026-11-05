import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PreferredContact } from '../../../generated/prisma/client.js';

/** The website contact form: name and phone are required, the rest is optional. */
export class CreateContactRequestDto {
  @ApiProperty({ description: 'Cloudflare Turnstile token from the form.' })
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  turnstileToken: string;

  @ApiPropertyOptional({
    description: 'Honeypot field. Must stay empty; a filled value is rejected.',
    example: '',
  })
  @IsOptional()
  @IsString()
  @MaxLength(0, { message: 'must be empty' })
  website?: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiProperty({ example: '+92' })
  @IsString()
  @Matches(/^\+?\d{1,3}$/, { message: 'must be a country code like +92' })
  countryCode: string;

  @ApiProperty({ example: '0300 1234567' })
  @IsString()
  @Matches(/^[\d\s\-()]{6,20}$/, { message: 'must be a valid phone number' })
  phoneNumber: string;

  @ApiPropertyOptional({ example: 'ayesha@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({ example: 'Islamabad' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional({ enum: PreferredContact, example: PreferredContact.whatsapp })
  @IsOptional()
  @IsEnum(PreferredContact)
  preferredContact?: PreferredContact;

  @ApiPropertyOptional({ example: 'Please call me back about a Hunza trip.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;
}
