import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import { LeadNoteKind } from '../../generated/prisma/client.js';
import { NOTE_TEXT_MAX_LENGTH } from '../leads.logic.js';
import { LeadPersonRefDto } from './lead-response.dto.js';

export class CreateLeadNoteDto {
  @ApiProperty({
    description: '1 to 2000 characters after trimming',
    example: 'Called, will confirm dates tomorrow.',
    maxLength: NOTE_TEXT_MAX_LENGTH,
  })
  @IsString()
  @MaxLength(NOTE_TEXT_MAX_LENGTH)
  text!: string;
}

export class LeadNoteResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Called, will confirm dates tomorrow.' })
  text!: string;

  @ApiProperty({ enum: LeadNoteKind, example: LeadNoteKind.staff })
  kind!: LeadNoteKind;

  @ApiProperty({ type: LeadPersonRefDto })
  author!: LeadPersonRefDto;

  @ApiProperty({ example: '2026-11-12T10:05:00.000Z' })
  createdAt!: string;
}
