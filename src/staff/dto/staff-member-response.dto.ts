import { ApiProperty } from '@nestjs/swagger';
import { STAFF_ROLES, type StaffRole } from '../../auth/permissions.js';
import { StaffPaginationMetaDto } from './pagination-meta.dto.js';

export class StaffMemberResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;

  @ApiProperty({ example: 'ayesha@example.com' })
  email!: string;

  @ApiProperty({ type: String, nullable: true, example: '+923001234567' })
  phone!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'https://lh3.googleusercontent.com/a/photo',
    description: 'Photo URL (Google or Facebook picture); the web shows initials when null',
  })
  image!: string | null;

  @ApiProperty({ enum: STAFF_ROLES, example: 'sales' })
  role!: StaffRole;

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty({ example: '2026-11-11T09:30:00.000Z' })
  createdAt!: string;
}

export class StaffListResponseDto {
  @ApiProperty({ type: [StaffMemberResponseDto] })
  data!: StaffMemberResponseDto[];

  @ApiProperty({ type: StaffPaginationMetaDto })
  meta!: StaffPaginationMetaDto;
}
