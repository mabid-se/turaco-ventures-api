import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { PageQueryDto } from '../../../common/http/page-query.dto.js';
import { toBoolean } from '../../../reviews/dto/admin-review.dto.js';
import { PaginationMetaDto } from '../../destinations/dto/public-destination-response.dto.js';

export class ListPublicReviewsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    description: 'Trip slug; adds the average rating',
    example: 'hunza-explorer',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  trip?: string;

  @ApiPropertyOptional({ description: '`true`: only reviews featured on the landing page' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  featured?: boolean;
}

export class PublicReviewAuthorDto {
  @ApiProperty({ example: 'Ayesha K.', description: 'First name and the initial of the last' })
  displayName!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Lahore' })
  city!: string | null;
}

export class PublicReviewTripDto {
  @ApiProperty({ example: 'hunza-explorer' })
  slug!: string;

  @ApiProperty({ example: 'Hunza Explorer' })
  title!: string;
}

export class PublicReviewDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 5 })
  rating!: number;

  @ApiProperty()
  text!: string;

  @ApiProperty({ type: String, nullable: true, example: '2026-08' })
  travelMonth!: string | null;

  @ApiProperty({ type: PublicReviewAuthorDto })
  author!: PublicReviewAuthorDto;

  @ApiProperty({ type: PublicReviewTripDto, nullable: true })
  trip!: PublicReviewTripDto | null;

  @ApiProperty({ description: '"Travelled with us" badge; always false until M6' })
  travelledWithUs!: boolean;

  @ApiProperty({ example: '2026-12-03T10:05:00.000Z' })
  publishedAt!: string;
}

export class PublicReviewSummaryDto {
  @ApiProperty({ type: Number, nullable: true, example: 4.3, description: 'One decimal' })
  averageRating!: number | null;

  @ApiProperty({ example: 12 })
  count!: number;
}

export class PublicReviewListDto {
  @ApiProperty({ type: [PublicReviewDto], description: 'Newest published first' })
  data!: PublicReviewDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;

  @ApiProperty({
    type: PublicReviewSummaryDto,
    nullable: true,
    description: 'The trip average, only with the `trip` filter',
  })
  summary!: PublicReviewSummaryDto | null;
}
