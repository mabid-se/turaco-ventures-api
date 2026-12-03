import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { ReviewStatus } from '../../generated/prisma/client.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { RATING_MAX, RATING_MIN, TEXT_MAX, TRAVEL_MONTH_PATTERN } from '../reviews.logic.js';

const MONTH_MESSAGE = 'must be a month like 2026-08';

export class CreateReviewDto {
  @ApiProperty({ example: 5, minimum: RATING_MIN, maximum: RATING_MAX })
  @IsInt()
  @Min(RATING_MIN)
  @Max(RATING_MAX)
  rating!: number;

  @ApiProperty({ description: '20 to 1,000 characters after trimming', maxLength: TEXT_MAX })
  @IsString()
  @MaxLength(TEXT_MAX + 100)
  text!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'A published trip; leave out for a general review',
  })
  @IsOptional()
  @IsUUID()
  tripId?: string;

  @ApiPropertyOptional({ example: '2026-08', description: 'When they travelled' })
  @IsOptional()
  @Matches(TRAVEL_MONTH_PATTERN, { message: MONTH_MESSAGE })
  travelMonth?: string;
}

/** M5-07: the trip cannot change; delete and post again instead. */
export class UpdateReviewDto {
  @ApiPropertyOptional({ example: 4, minimum: RATING_MIN, maximum: RATING_MAX })
  @IsOptional()
  @IsInt()
  @Min(RATING_MIN)
  @Max(RATING_MAX)
  rating?: number;

  @ApiPropertyOptional({
    description: '20 to 1,000 characters after trimming',
    maxLength: TEXT_MAX,
  })
  @IsOptional()
  @IsString()
  @MaxLength(TEXT_MAX + 100)
  text?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2026-08',
    description: '`null` clears it',
  })
  @IsOptional()
  @Matches(TRAVEL_MONTH_PATTERN, { message: MONTH_MESSAGE })
  travelMonth?: string | null;
}

export class ReviewTripRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'hunza-explorer' })
  slug!: string;

  @ApiProperty({ example: 'Hunza Explorer' })
  title!: string;
}

/** M5-07: a review as its author sees it. */
export class MyReviewDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 5 })
  rating!: number;

  @ApiProperty()
  text!: string;

  @ApiProperty({ type: String, nullable: true, example: '2026-08' })
  travelMonth!: string | null;

  @ApiProperty({
    type: ReviewTripRefDto,
    nullable: true,
    description: '`null` for a general review',
  })
  trip!: ReviewTripRefDto | null;

  @ApiProperty({ enum: ReviewStatus, example: ReviewStatus.pending })
  status!: ReviewStatus;

  @ApiProperty({ type: String, nullable: true, description: "Staff's reason when rejected" })
  rejectionReason!: string | null;

  @ApiProperty({ description: '"Travelled with us" badge; always false until trip runs (M6)' })
  travelledWithUs!: boolean;

  @ApiProperty({ example: '2026-12-03T10:05:00.000Z' })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true })
  publishedAt!: string | null;
}

export class MyReviewListDto {
  @ApiProperty({ type: [MyReviewDto], description: 'Newest first' })
  data!: MyReviewDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
