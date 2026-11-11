import { ApiProperty } from '@nestjs/swagger';
import { STAFF_ROLES, type StaffRole } from '../../auth/permissions.js';

export class PublicStaffInviteResponseDto {
  @ApiProperty({ example: 'ayesha@example.com' })
  email!: string;

  @ApiProperty({ enum: STAFF_ROLES, example: 'sales' })
  role!: StaffRole;

  @ApiProperty({ example: '2026-11-18T09:30:00.000Z' })
  expiresAt!: string;

  @ApiProperty({ example: false })
  expired!: boolean;
}
