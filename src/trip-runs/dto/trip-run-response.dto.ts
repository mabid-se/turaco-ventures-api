import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { TRIP_RUN_STATUSES, type TripRunStatusValue } from '../trip-runs.logic.js';

export class TripRunTripDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  title!: string;

  @ApiProperty({ example: 'hunza-valley' })
  slug!: string;
}

/** A trip run named by an expense or a payment. */
export class TripRunRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'TR-2026-0001' })
  number!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  title!: string;
}

export class TripRunDepartureDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: '2027-01-09' })
  startDate!: string;
}

export class TripRunQuotationDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'QT-2026-0012' })
  number!: string;
}

export class TripRunCustomerDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;
}

export class TripRunStaffDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Usman Tariq' })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  image!: string | null;
}

/** M6-01b: a person on the run's staff list. */
export class TripRunStaffMemberDto extends TripRunStaffDto {
  @ApiProperty({
    description:
      'False when the person was deactivated or moved out of operations after being put on the run',
  })
  active!: boolean;
}

/** M6-01: a trip run as staff see it, in the list and the detail. */
export class TripRunDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: 'TR-2026-0001',
    description: 'Its readable id in addresses; never reused',
  })
  number!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  title!: string;

  @ApiProperty({ example: '2027-02-01' })
  startDate!: string;

  @ApiProperty({ example: '2027-02-03' })
  endDate!: string;

  @ApiProperty({ enum: TRIP_RUN_STATUSES, enumName: 'TripRunStatus' })
  status!: TripRunStatusValue;

  @ApiProperty({ example: 'Ayesha Khan' })
  customerName!: string;

  @ApiProperty({ example: 3 })
  peopleCount!: number;

  @ApiProperty({ type: String, nullable: true })
  notes!: string | null;

  @ApiProperty({ type: TripRunTripDto, nullable: true })
  trip!: TripRunTripDto | null;

  @ApiProperty({ type: TripRunDepartureDto, nullable: true })
  departure!: TripRunDepartureDto | null;

  @ApiProperty({ type: TripRunQuotationDto, nullable: true })
  quotation!: TripRunQuotationDto | null;

  @ApiProperty({ type: TripRunCustomerDto, nullable: true, description: "The customer's account" })
  customer!: TripRunCustomerDto | null;

  @ApiProperty({ type: TripRunStaffDto })
  createdBy!: TripRunStaffDto;

  @ApiProperty({
    type: [TripRunStaffMemberDto],
    description: 'M6-01b: the operations people on the run, A to Z; empty when nobody is assigned',
  })
  staff!: TripRunStaffMemberDto[];

  @ApiProperty({ example: '2026-12-05T10:05:00.000Z' })
  createdAt!: string;

  @ApiProperty({ example: '2026-12-05T10:05:00.000Z' })
  updatedAt!: string;
}

export class TripRunListDto {
  @ApiProperty({ type: [TripRunDto], description: 'Latest start date first' })
  data!: TripRunDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

/** M6-01b: the people who can be put on a run. */
export class TripRunStaffOptionsDto {
  @ApiProperty({ type: [TripRunStaffDto], description: 'Active operations users, A to Z by name' })
  data!: TripRunStaffDto[];
}
