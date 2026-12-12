import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsIP, IsISO8601, IsOptional, IsString, Length } from 'class-validator';
import { PageQueryDto } from '../../common/http/page-query.dto.js';
import { trimText } from '../../hotels/dto/hotel-input.helpers.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import {
  BLOCK_KINDS,
  BLOCK_STATUSES,
  type BlockKind,
  type BlockStatus,
} from '../ip-blocks.logic.js';

/** M7-09 AC-5: block one address by hand. */
export class CreateIpBlockDto {
  @ApiProperty({ example: '203.0.113.50' })
  @IsIP()
  ip!: string;

  @ApiProperty({ example: 'Sent 500 quote requests in an hour', minLength: 3, maxLength: 200 })
  @Transform(trimText)
  @IsString()
  @Length(3, 200)
  reason!: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'When the block ends by itself; leave out to block until someone unblocks it',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  endsAt?: string;
}

/** M7-09 AC-8: `GET /admin/ip-blocks` filters; they combine. */
export class ListIpBlocksQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: BLOCK_STATUSES, enumName: 'IpBlockStatus' })
  @IsOptional()
  @IsIn(BLOCK_STATUSES)
  status?: BlockStatus;

  @ApiPropertyOptional({ enum: BLOCK_KINDS, enumName: 'IpBlockKind' })
  @IsOptional()
  @IsIn(BLOCK_KINDS)
  kind?: BlockKind;

  @ApiPropertyOptional({ example: '203.0.113.50' })
  @IsOptional()
  @IsIP()
  ip?: string;
}

export class IpBlockPersonDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hina Raza' })
  name!: string;
}

/** One block. */
export class IpBlockDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: '203.0.113.50' })
  ip!: string;

  @ApiProperty({ enum: BLOCK_KINDS, enumName: 'IpBlockKind' })
  kind!: BlockKind;

  @ApiProperty({
    enum: BLOCK_STATUSES,
    enumName: 'IpBlockStatus',
    description: 'Ended once unblocked or once its end time passes',
  })
  status!: BlockStatus;

  @ApiProperty({ example: '20 refused requests in 10 minutes' })
  reason!: string;

  @ApiProperty({ format: 'date-time' })
  startsAt!: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'null: until someone unblocks it',
  })
  endsAt!: string | null;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'When an admin unblocked it',
  })
  endedAt!: string | null;

  @ApiProperty({
    type: IpBlockPersonDto,
    nullable: true,
    description: 'null for an automatic block',
  })
  createdBy!: IpBlockPersonDto | null;

  @ApiProperty({ type: IpBlockPersonDto, nullable: true })
  endedBy!: IpBlockPersonDto | null;

  @ApiProperty({ example: 14, description: 'Requests answered 403 because of this block' })
  stoppedCount!: number;
}

export class IpBlockListDto {
  @ApiProperty({ type: [IpBlockDto] })
  data!: IpBlockDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
