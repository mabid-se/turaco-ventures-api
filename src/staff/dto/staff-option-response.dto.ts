import { ApiProperty } from '@nestjs/swagger';
import { STAFF_ROLES, type StaffRole } from '../../auth/permissions.js';

/** One person the super admin or an admin can assign a lead to (M2-13). */
export class StaffOptionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Bilal Ahmed' })
  name!: string;

  @ApiProperty({ enum: STAFF_ROLES, example: 'sales' })
  role!: StaffRole;
}

export class StaffOptionsResponseDto {
  @ApiProperty({ type: [StaffOptionDto], description: 'Active assignable staff, A to Z by name' })
  data!: StaffOptionDto[];
}
