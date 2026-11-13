import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, ValidateIf } from 'class-validator';

/**
 * Every field is optional, but at least one of name or phone is required; the
 * "at least one" rule and the trim/normalize rules live in `profile.logic.ts`.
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
}
