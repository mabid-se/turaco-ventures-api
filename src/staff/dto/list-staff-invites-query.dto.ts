import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from './list-staff-query.dto.js';

export const INVITE_STATUS_FILTERS = ['pending', 'expired'] as const;
export type InviteStatusFilter = (typeof INVITE_STATUS_FILTERS)[number];

export class ListStaffInvitesQueryDto {
  @ApiPropertyOptional({ description: 'Page number, starting at 1', example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    description: 'Rows per page',
    example: DEFAULT_PAGE_SIZE,
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({
    description: 'Omit for both pending and expired invites',
    enum: INVITE_STATUS_FILTERS,
    example: 'pending',
  })
  @IsOptional()
  @IsIn(INVITE_STATUS_FILTERS)
  status?: InviteStatusFilter;

  @ApiPropertyOptional({
    description: 'Matches the invited email, case-insensitively',
    example: 'ayesha',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
