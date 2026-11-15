import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsIn, IsOptional, IsString } from 'class-validator';
import { VENDOR_TEXT_LIMITS, VENDOR_TYPES, type VendorTypeValue } from '../vendors.logic.js';

/**
 * Every field is optional at the class-validator level so the "required on
 * create", "both or neither" phone and length rules produce the single field
 * error the spec asks for from `vendors.logic.ts`.
 *
 * `id`, `code`, `createdAt` and `deletedAt` are not declared, so the global
 * whitelist pipe strips them from the body.
 */
export class CreateVendorDto {
  @ApiPropertyOptional({
    description: 'Required, trimmed, 1 to 120 characters',
    example: 'Karim Hotel Skardu',
    maxLength: VENDOR_TEXT_LIMITS.name,
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    description: 'One or more vendor types; duplicates are removed',
    enum: VENDOR_TYPES,
    isArray: true,
    example: ['hotel', 'restaurant'],
  })
  @IsOptional()
  @IsArray()
  @IsIn(VENDOR_TYPES, { each: true })
  types?: VendorTypeValue[];

  @ApiPropertyOptional({
    description: 'Country code, for example +92. Required with phoneNumber.',
    example: '+92',
  })
  @IsOptional()
  @IsString()
  countryCode?: string;

  @ApiPropertyOptional({
    description: 'Local number, for example 0300 1234567. Required with countryCode.',
    example: '0300 1234567',
  })
  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @ApiPropertyOptional({
    description: 'Trimmed, up to 120 characters',
    example: 'Karim Baig',
    maxLength: VENDOR_TEXT_LIMITS.contactPerson,
  })
  @IsOptional()
  @IsString()
  contactPerson?: string;

  @ApiPropertyOptional({
    description: 'Trimmed, up to 120 characters',
    example: 'Ali (manager)',
    maxLength: VENDOR_TEXT_LIMITS.secondaryContactName,
  })
  @IsOptional()
  @IsString()
  secondaryContactName?: string;

  @ApiPropertyOptional({
    description: 'Country code of the second phone; send both halves or neither',
    example: '+92',
  })
  @IsOptional()
  @IsString()
  secondaryCountryCode?: string;

  @ApiPropertyOptional({
    description: 'Local number of the second phone; send both halves or neither',
    example: '0345 1234567',
  })
  @IsOptional()
  @IsString()
  secondaryPhoneNumber?: string;

  @ApiPropertyOptional({
    description: 'Trimmed, up to 100 characters',
    example: 'Skardu',
    maxLength: VENDOR_TEXT_LIMITS.city,
  })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({
    description: 'Trimmed, up to 300 characters',
    example: 'Near Shangrila Chowk, Skardu Road',
    maxLength: VENDOR_TEXT_LIMITS.address,
  })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({
    description: 'Staff-only note, trimmed, up to 2000 characters',
    example: 'Prefers WhatsApp.',
    maxLength: VENDOR_TEXT_LIMITS.notes,
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
