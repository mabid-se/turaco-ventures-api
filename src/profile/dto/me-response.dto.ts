import { ApiProperty } from '@nestjs/swagger';
import { ROLES, type Role } from '../../auth/permissions.js';

/** Who the signed-in user is, and the only source the web needs for a session. */
export class MeResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;

  @ApiProperty({ example: 'ayesha@example.com' })
  email!: string;

  @ApiProperty({ example: true })
  emailVerified!: boolean;

  @ApiProperty({ type: String, nullable: true, example: null })
  image!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '+923001234567' })
  phone!: string | null;

  @ApiProperty({ enum: ROLES, example: 'sales' })
  role!: Role;

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty({ example: '2026-11-11T09:30:00.000Z' })
  createdAt!: string;
}
