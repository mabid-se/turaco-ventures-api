import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsIn, IsOptional, IsString, ValidateIf } from 'class-validator';
import { VENDOR_TEXT_LIMITS, VENDOR_TYPES, type VendorTypeValue } from '../vendors.logic.js';

/**
 * Any subset of the create fields, at least one.
 *
 * `name`, `types` and the primary phone may change but never be cleared, so
 * `ValidateIf` (not `IsOptional`) keeps an explicit `null` visible to the
 * validator and it is refused. The optional text fields and the second phone
 * accept `null`, which clears them.
 */
export class UpdateVendorDto {
  @ApiPropertyOptional({
    description: 'Trimmed, 1 to 120 characters; cannot be cleared',
    example: 'Karim Hotel Skardu',
    maxLength: VENDOR_TEXT_LIMITS.name,
  })
  @ValidateIf((_dto: UpdateVendorDto, value: unknown) => value !== undefined)
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    description: 'One or more vendor types; cannot be emptied',
    enum: VENDOR_TYPES,
    isArray: true,
    example: ['hotel', 'guide'],
  })
  @ValidateIf((_dto: UpdateVendorDto, value: unknown) => value !== undefined)
  @IsArray()
  @IsIn(VENDOR_TYPES, { each: true })
  types?: VendorTypeValue[];

  @ApiPropertyOptional({
    description: 'Country code, for example +92. Required with phoneNumber.',
    example: '+92',
  })
  @ValidateIf((_dto: UpdateVendorDto, value: unknown) => value !== undefined)
  @IsString()
  countryCode?: string;

  @ApiPropertyOptional({
    description: 'Local number. Required with countryCode; cannot be cleared.',
    example: '0300 1234567',
  })
  @ValidateIf((_dto: UpdateVendorDto, value: unknown) => value !== undefined)
  @IsString()
  phoneNumber?: string;

  @ApiPropertyOptional({
    description: 'Trimmed, up to 120 characters. `null` clears it.',
    type: String,
    nullable: true,
    example: 'Karim Baig',
    maxLength: VENDOR_TEXT_LIMITS.contactPerson,
  })
  @IsOptional()
  @IsString()
  contactPerson?: string | null;

  @ApiPropertyOptional({
    description: 'Trimmed, up to 120 characters. `null` clears it.',
    type: String,
    nullable: true,
    example: 'Ali (manager)',
    maxLength: VENDOR_TEXT_LIMITS.secondaryContactName,
  })
  @IsOptional()
  @IsString()
  secondaryContactName?: string | null;

  @ApiPropertyOptional({
    description: 'Send both halves of the second phone, or both as `null` to clear it.',
    type: String,
    nullable: true,
    example: '+92',
  })
  @IsOptional()
  @IsString()
  secondaryCountryCode?: string | null;

  @ApiPropertyOptional({
    description: 'Send both halves of the second phone, or both as `null` to clear it.',
    type: String,
    nullable: true,
    example: '0345 1234567',
  })
  @IsOptional()
  @IsString()
  secondaryPhoneNumber?: string | null;

  @ApiPropertyOptional({
    description: 'Trimmed, up to 100 characters. `null` clears it.',
    type: String,
    nullable: true,
    example: 'Skardu',
    maxLength: VENDOR_TEXT_LIMITS.city,
  })
  @IsOptional()
  @IsString()
  city?: string | null;

  @ApiPropertyOptional({
    description: 'Trimmed, up to 300 characters. `null` clears it.',
    type: String,
    nullable: true,
    example: 'Near Shangrila Chowk, Skardu Road',
    maxLength: VENDOR_TEXT_LIMITS.address,
  })
  @IsOptional()
  @IsString()
  address?: string | null;

  @ApiPropertyOptional({
    description: 'Staff-only note, trimmed, up to 2000 characters. `null` clears it.',
    type: String,
    nullable: true,
    example: 'Prefers WhatsApp.',
    maxLength: VENDOR_TEXT_LIMITS.notes,
  })
  @IsOptional()
  @IsString()
  notes?: string | null;
}
