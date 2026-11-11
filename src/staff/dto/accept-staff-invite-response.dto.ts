import { ApiProperty } from '@nestjs/swagger';
import { STAFF_ROLES, type StaffRole } from '../../auth/permissions.js';

export class AcceptStaffInviteResponseDto {
  @ApiProperty({ example: 'ayesha@example.com' })
  email!: string;

  @ApiProperty({ enum: STAFF_ROLES, example: 'sales' })
  role!: StaffRole;
}
