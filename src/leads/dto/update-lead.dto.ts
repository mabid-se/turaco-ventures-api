import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { LeadStatus } from '../../generated/prisma/client.js';
import { LEAD_STATUSES, type LeadStatusValue } from '../leads.logic.js';

/**
 * At least one field is required; the service answers `400` when both are
 * missing. `ValidateIf` (not `IsOptional`) is used for `status` so an explicit
 * `null` is refused instead of slipping through as "absent".
 */
export class UpdateLeadDto {
  @ApiPropertyOptional({ enum: LeadStatus, example: LeadStatus.in_discussion })
  @ValidateIf((_dto: UpdateLeadDto, value: unknown) => value !== undefined)
  @IsIn(LEAD_STATUSES)
  status?: LeadStatusValue;

  @ApiPropertyOptional({
    description: 'A user id to assign, or `null` to unassign',
    format: 'uuid',
    nullable: true,
    example: '6f1c2f7e-3b7a-4b2c-9f3e-1d2c3b4a5e6f',
  })
  @IsOptional()
  @IsUUID()
  assignedToId?: string | null;
}
