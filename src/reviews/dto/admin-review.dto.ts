import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PageQueryDto } from '../../common/http/page-query.dto.js';
import { ModeParam, UuidsParam, ValuesParam } from '../../common/listing/list-filter.decorators.js';
import { ReviewStatus } from '../../generated/prisma/client.js';
import type { FilterMode } from '../../leads/lead-list.logic.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import {
  MODERATION_TARGETS,
  REJECTION_REASON_MAX,
  type ModerationTarget,
} from '../review-moderation.logic.js';
import { MyReviewDto } from './my-review.dto.js';

/** Query strings carry `true`/`false`; anything else is left for `@IsBoolean` to refuse. */
export function toBoolean({ value }: { value: unknown }): unknown {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return value;
}

export class ListReviewsQueryDto extends PageQueryDto {
  @ValuesParam({
    values: Object.values(ReviewStatus),
    enumName: 'ReviewStatus',
    description: 'One or more statuses',
    example: ['pending'],
  })
  status?: ReviewStatus[];

  @ModeParam()
  statusMode?: FilterMode;

  @UuidsParam('Reviews of these trips')
  tripId?: string[];

  @ApiPropertyOptional({ description: '`true`: featured only; `false`: not featured' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  featured?: boolean;
}

/** M5-08: send at least one field. */
export class ModerateReviewDto {
  @ApiPropertyOptional({ enum: MODERATION_TARGETS, enumName: 'ReviewModerationStatus' })
  @IsOptional()
  @IsIn(MODERATION_TARGETS)
  status?: ModerationTarget;

  @ApiPropertyOptional({
    description: 'Required when rejecting: 5 to 300 characters, shown to the customer',
    example: 'Please remove the phone number from the text',
  })
  @IsOptional()
  @IsString()
  @MaxLength(REJECTION_REASON_MAX)
  rejectionReason?: string;

  @ApiPropertyOptional({ description: 'Show on the landing page (published reviews only)' })
  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;
}

export class ReviewCustomerDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;

  @ApiProperty({ example: 'ayesha@example.com' })
  email!: string;

  @ApiProperty({ type: String, nullable: true })
  image!: string | null;
}

export class ReviewModeratorDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Sara Ali' })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  image!: string | null;
}

/** M5-08: a review as staff see it. */
export class AdminReviewDto extends MyReviewDto {
  @ApiProperty()
  isFeatured!: boolean;

  @ApiProperty({ type: ReviewCustomerDto })
  customer!: ReviewCustomerDto;

  @ApiProperty({ type: ReviewModeratorDto, nullable: true })
  moderatedBy!: ReviewModeratorDto | null;
}

export class AdminReviewListDto {
  @ApiProperty({ type: [AdminReviewDto], description: 'Newest first' })
  data!: AdminReviewDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
