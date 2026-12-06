import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';
import { ROLES, type Role } from '../../auth/permissions.js';
import { PageQueryDto } from '../../common/http/page-query.dto.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  type AuditAction,
  type AuditEntityValue,
  type Snapshot,
} from '../audit.logic.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'must be a date like 2026-05-12';

/** M7-01: `GET /admin/audit-log` filters; they combine. */
export class ListAuditLogQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: AUDIT_ENTITIES, enumName: 'AuditEntity' })
  @IsOptional()
  @IsIn(AUDIT_ENTITIES)
  entity?: AuditEntityValue;

  @ApiPropertyOptional({ format: 'uuid', description: 'One record: its history' })
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'The staff member who made the change' })
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'On or after this Pakistan day' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'On or before this Pakistan day' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  to?: string;
}

export class AuditActorDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hina Raza' })
  name!: string;

  @ApiProperty({ enum: ROLES, enumName: 'UserRole', description: 'The role today' })
  role!: Role;
}

/** One audit entry. */
export class AuditEntryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: AuditActorDto })
  actor!: AuditActorDto;

  @ApiProperty({ enum: AUDIT_ENTITIES, enumName: 'AuditEntity' })
  entity!: AuditEntityValue;

  @ApiProperty({ format: 'uuid' })
  entityId!: string;

  @ApiProperty({ enum: AUDIT_ACTIONS, enumName: 'AuditAction' })
  action!: AuditAction;

  @ApiProperty({ example: 'Payment RC-2026-0008 updated: amount' })
  summary!: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    example: { amount: 50_000 },
    description: 'The changed fields before; null on create. Free text shows as "changed".',
  })
  before!: Snapshot | null;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    example: { amount: 60_000 },
    description: 'The changed fields after; null on archive. Free text shows as "changed".',
  })
  after!: Snapshot | null;
}

export class AuditLogListDto {
  @ApiProperty({ type: [AuditEntryDto] })
  data!: AuditEntryDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
