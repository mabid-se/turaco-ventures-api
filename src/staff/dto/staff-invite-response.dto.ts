import { ApiProperty } from '@nestjs/swagger';
import { STAFF_ROLES, type StaffRole } from '../../auth/permissions.js';
import { StaffPaginationMetaDto } from './pagination-meta.dto.js';

export class StaffInviteInviterDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Owner' })
  name!: string;
}

export class StaffInviteResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'ayesha@example.com' })
  email!: string;

  @ApiProperty({ enum: STAFF_ROLES, example: 'sales' })
  role!: StaffRole;

  @ApiProperty({ enum: ['pending', 'expired'], example: 'pending' })
  status!: 'pending' | 'expired';

  @ApiProperty({ example: '2026-11-18T09:30:00.000Z' })
  expiresAt!: string;

  @ApiProperty({ example: '2026-11-11T09:30:00.000Z' })
  createdAt!: string;

  @ApiProperty({
    type: () => StaffInviteInviterDto,
    nullable: true,
    description: 'The super admin who sent the invite, or null if that user is gone',
    example: { id: 'uuid', name: 'Owner' },
  })
  invitedBy!: StaffInviteInviterDto | null;
}

export class StaffInviteListResponseDto {
  @ApiProperty({ type: [StaffInviteResponseDto] })
  data!: StaffInviteResponseDto[];

  @ApiProperty({ type: StaffPaginationMetaDto })
  meta!: StaffPaginationMetaDto;
}
