import { ApiProperty } from '@nestjs/swagger';
import { STAFF_ROLES, type StaffRole } from '../../auth/permissions.js';
import { StaffInviteInviterDto } from './staff-invite-response.dto.js';

export class CreatedStaffInviteResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'ayesha@example.com' })
  email!: string;

  @ApiProperty({ enum: STAFF_ROLES, example: 'sales' })
  role!: StaffRole;

  @ApiProperty({ enum: ['pending'], example: 'pending' })
  status!: 'pending';

  @ApiProperty({ example: '2026-11-18T09:30:00.000Z' })
  expiresAt!: string;

  @ApiProperty({ example: '2026-11-11T09:30:00.000Z' })
  createdAt!: string;

  @ApiProperty({ type: () => StaffInviteInviterDto })
  invitedBy!: { id: string; name: string };

  @ApiProperty({
    description:
      'Shown once, so the super admin can share it if the email does not arrive. Only a hash is stored, so it cannot be shown again.',
    example: 'https://turacoventures.vercel.app/accept-invite?token=<token>',
  })
  inviteUrl!: string;
}
