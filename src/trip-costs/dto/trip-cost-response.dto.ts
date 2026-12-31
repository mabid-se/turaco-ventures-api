import { ApiProperty } from '@nestjs/swagger';
import { COST_LINE_TYPES, type CostLineType } from '../trip-costs.logic.js';

const NULLABLE_NUMBER = { type: Number, nullable: true } as const;
const NULLABLE_TEXT = { type: String, nullable: true } as const;

export class TripCostLineDto {
  @ApiProperty({ enum: COST_LINE_TYPES, enumName: 'TripCostLineType', example: 'per_person_day' })
  type!: CostLineType;

  @ApiProperty({ example: 'Food' })
  label!: string;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 1_500, description: 'Empty on `fuel` lines' })
  price!: number | null;

  @ApiProperty({ ...NULLABLE_NUMBER, example: null, description: 'Only on `fuel` lines' })
  km!: number | null;

  @ApiProperty({ ...NULLABLE_NUMBER, example: null, description: 'Only on hotel nights' })
  nights!: number | null;

  @ApiProperty({ ...NULLABLE_NUMBER, example: null, description: 'Only on `per_unit` lines' })
  quantity!: number | null;

  @ApiProperty({ example: false })
  payingGuestsOnly!: boolean;

  @ApiProperty({ example: 94_500, description: 'Worked out by the server, whole PKR' })
  total!: number;
}

export class TripCostCityResultDto {
  @ApiProperty({ example: 'Lahore' })
  city!: string;

  @ApiProperty({ example: 800 })
  extraKm!: number;

  @ApiProperty({ example: 8_000 })
  extraAmount!: number;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 15_000 })
  sellingPrice!: number | null;

  @ApiProperty({ example: 48_800, description: 'Fuel for the extra km plus the extra amount' })
  extraCost!: number;

  @ApiProperty({ example: 291_810 })
  totalCost!: number;

  @ApiProperty({ example: 13_896, description: 'Total / paying guests, to the nearest rupee' })
  costPerPerson!: number;

  @ApiProperty({
    ...NULLABLE_NUMBER,
    example: 1_104,
    description: 'Negative below cost; empty without a selling price',
  })
  profitPerPerson!: number | null;
}

export class TripCostCityDto extends TripCostCityResultDto {
  @ApiProperty({
    format: 'uuid',
    description: 'For `use-price`; saving the cities again gives new ids',
  })
  id!: string;
}

class TripCostTotalsDto {
  @ApiProperty({ example: 24, description: 'Paying guests plus staff' })
  people!: number;

  @ApiProperty({ example: 243_010, description: 'Without any extra for a city' })
  totalCost!: number;

  @ApiProperty({ example: 11_572 })
  costPerPerson!: number;

  @ApiProperty({
    type: [String],
    example: ['Hotel nights add up to 9; a 7-day trip has 6'],
    description: 'To show the owner; a version with warnings can be saved',
  })
  warnings!: string[];

  @ApiProperty({ type: [TripCostLineDto] })
  lines!: TripCostLineDto[];
}

export class TripCostPreviewDto extends TripCostTotalsDto {
  @ApiProperty({ type: [TripCostCityResultDto] })
  cities!: TripCostCityResultDto[];
}

export class TripCostDto extends TripCostTotalsDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  tripId!: string;

  @ApiProperty({ example: 'neelum-valley' })
  tripSlug!: string;

  @ApiProperty({ example: 'Summer 2025, coaster' })
  name!: string;

  @ApiProperty({ example: 3 })
  days!: number;

  @ApiProperty({ example: 21 })
  payingGuests!: number;

  @ApiProperty({ example: 3 })
  staff!: number;

  @ApiProperty({ example: 1 })
  vehicles!: number;

  @ApiProperty({ example: 5 })
  kmPerLitre!: number;

  @ApiProperty({ example: 255 })
  petrolPrice!: number;

  @ApiProperty({ type: [TripCostCityDto] })
  cities!: TripCostCityDto[];

  @ApiProperty({
    ...NULLABLE_NUMBER,
    example: 13_500,
    description: "The price last made the trip's price from this version",
  })
  usedPrice!: number | null;

  @ApiProperty({ ...NULLABLE_TEXT, format: 'date-time', example: '2026-12-31T09:30:00.000Z' })
  usedPriceAt!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

export class CompanyPriceDto {
  @ApiProperty({ example: 'Blue Sky Tours' })
  name!: string;

  @ApiProperty({ example: 14_000 })
  price!: number;

  @ApiProperty({ ...NULLABLE_TEXT, example: 'Lahore' })
  city!: string | null;

  @ApiProperty({ ...NULLABLE_TEXT, example: 'May 2025' })
  note!: string | null;
}

export class CompanyPriceListDto {
  @ApiProperty({ type: [CompanyPriceDto] })
  data!: CompanyPriceDto[];

  @ApiProperty({ ...NULLABLE_NUMBER, example: 14_833, description: 'Empty for an empty list' })
  average!: number | null;
}

export class TripCostListDto {
  @ApiProperty({ format: 'uuid' })
  tripId!: string;

  @ApiProperty({ example: 'neelum-valley' })
  tripSlug!: string;

  @ApiProperty({ example: 'Neelum Valley' })
  tripTitle!: string;

  @ApiProperty({ example: 3 })
  tripDays!: number;

  @ApiProperty({ example: 13_500, description: "The trip's price now" })
  tripPrice!: number;

  @ApiProperty({ type: [TripCostDto], description: 'Newest first, without archived ones' })
  versions!: TripCostDto[];

  @ApiProperty({ type: CompanyPriceListDto })
  companyPrices!: CompanyPriceListDto;
}

export class UsedTripCostPriceDto {
  @ApiProperty({ type: TripCostDto })
  version!: TripCostDto;

  @ApiProperty({ example: 13_500, description: "The trip's new price" })
  tripPrice!: number;
}
