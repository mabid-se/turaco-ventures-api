import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, MaxLength } from 'class-validator';
import { STAFF_ROLES, type StaffRole } from '../../auth/permissions.js';

export class CreateStaffInviteDto {
  @ApiProperty({ example: 'ayesha@example.com', maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({
    description: 'A staff role; `customer` and unknown values are refused',
    enum: STAFF_ROLES,
    example: 'sales',
  })
  @IsIn(STAFF_ROLES)
  role!: StaffRole;
}
