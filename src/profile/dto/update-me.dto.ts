import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsObject, IsOptional, IsString, ValidateIf, ValidateNested } from 'class-validator';
import { PREFERRED_CONTACTS, type PreferredContactValue } from '../profile.logic.js';

/** Name and phone of the person to call in an emergency; the rules live in the logic file. */
export class EmergencyContactInputDto {
  @ApiPropertyOptional({
    description: 'Trimmed first, then 1 to 100 characters',
    example: 'Usman Khan',
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: '+92' })
  @IsOptional()
  @IsString()
  countryCode?: string;

  @ApiPropertyOptional({ example: '0300 1112223' })
  @IsOptional()
  @IsString()
  phoneNumber?: string;
}

/**
 * Every field is optional, but at least one profile field is required; the
 * "at least one" rule and the trim/normalize rules live in `profile.logic.ts`.
 * For the M2-14 fields `null` clears the field.
 *
 * `ValidateIf` (not `IsOptional`) is used for `name` and `countryCode` so an
 * explicit `null` is refused instead of slipping through as "not sent".
 * `phoneNumber` allows `null`: that is how a user removes their phone.
 *
 * An `id`, `userId`, `role`, `isActive`, `email` or `emailVerified` in the body
 * is stripped by the global whitelist pipe and can never reach the database.
 */
export class UpdateMeDto {
  @ApiPropertyOptional({
    description: 'Trimmed first, then 1 to 100 characters',
    example: 'Ayesha Khan',
  })
  @ValidateIf((_dto: UpdateMeDto, value: unknown) => value !== undefined)
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    description: 'Country code, for example +92. Required when phoneNumber is a string.',
    example: '+92',
  })
  @ValidateIf((_dto: UpdateMeDto, value: unknown) => value !== undefined)
  @IsString()
  countryCode?: string;

  @ApiPropertyOptional({
    description: 'Local number, for example 0300 1234567. `null` removes the phone.',
    type: String,
    nullable: true,
    example: '0300 1234567',
  })
  @IsOptional()
  @IsString()
  phoneNumber?: string | null;

  @ApiPropertyOptional({
    description: 'Country code of the second phone. Required when secondPhoneNumber is a string.',
    example: '+92',
  })
  @ValidateIf((_dto: UpdateMeDto, value: unknown) => value !== undefined)
  @IsString()
  secondCountryCode?: string;

  @ApiPropertyOptional({
    description: 'Second local number. `null` removes the second phone.',
    type: String,
    nullable: true,
    example: '0321 7654321',
  })
  @IsOptional()
  @IsString()
  secondPhoneNumber?: string | null;

  @ApiPropertyOptional({
    description: 'Trimmed first, then 1 to 100 characters. `null` clears it.',
    type: String,
    nullable: true,
    example: 'Lahore',
  })
  @IsOptional()
  @IsString()
  city?: string | null;

  @ApiPropertyOptional({ enum: PREFERRED_CONTACTS, nullable: true, example: 'whatsapp' })
  @IsOptional()
  @IsIn(PREFERRED_CONTACTS)
  preferredContact?: PreferredContactValue | null;

  @ApiPropertyOptional({
    description: 'Name and phone together. `null` clears both.',
    type: EmergencyContactInputDto,
    nullable: true,
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EmergencyContactInputDto)
  emergencyContact?: EmergencyContactInputDto | null;

  @ApiPropertyOptional({
    description: 'A calendar day `YYYY-MM-DD`, from 1900 up to today. `null` clears it.',
    type: String,
    nullable: true,
    example: '1994-05-12',
  })
  @IsOptional()
  @IsString()
  dateOfBirth?: string | null;
}
