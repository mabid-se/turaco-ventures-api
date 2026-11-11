import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { STAFF_ROLES, type StaffRole } from '../../auth/permissions.js';

/**
 * At least one field is required; the service answers `400` when both are
 * missing, so the check lives next to the other staff rules.
 */
export class UpdateStaffDto {
  @ApiPropertyOptional({
    description: 'A staff role. `customer` is refused; only invites grant that.',
    enum: STAFF_ROLES,
    example: 'operations',
  })
  @IsOptional()
  @IsIn(STAFF_ROLES)
  role?: StaffRole;

  @ApiPropertyOptional({
    description: '`false` deactivates the account and deletes every session',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
