import { ApiProperty } from '@nestjs/swagger';
import { ROLES, type Role } from '../../auth/permissions.js';
import {
  PREFERRED_CONTACTS,
  SIGN_IN_METHODS,
  type PreferredContactValue,
  type SignInMethod,
} from '../profile.logic.js';

export class EmergencyContactDto {
  @ApiProperty({ example: 'Usman Khan' })
  name!: string;

  @ApiProperty({ example: '+923001112223' })
  phone!: string;
}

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

  @ApiProperty({ type: String, nullable: true, example: '+923217654321' })
  secondPhone!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Lahore' })
  city!: string | null;

  @ApiProperty({ enum: PREFERRED_CONTACTS, nullable: true, example: 'whatsapp' })
  preferredContact!: PreferredContactValue | null;

  @ApiProperty({ type: EmergencyContactDto, nullable: true })
  emergencyContact!: EmergencyContactDto | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '1994-05-12',
    description: 'A calendar day (YYYY-MM-DD), no time',
  })
  dateOfBirth!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-11-28T09:30:00.000Z',
    description: 'The newest sign-in (usually the current one)',
  })
  lastSignInAt!: string | null;

  @ApiProperty({ enum: SIGN_IN_METHODS, isArray: true, example: ['email', 'google'] })
  signInMethods!: SignInMethod[];

  @ApiProperty({ enum: ROLES, example: 'sales' })
  role!: Role;

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty({ example: '2026-11-11T09:30:00.000Z' })
  createdAt!: string;
}
