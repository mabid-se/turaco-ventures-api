import { ApiProperty } from '@nestjs/swagger';

/** The three numbers on the admin dashboard. Plain counts, never lead data. */
export class AdminDashboardResponseDto {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 12,
    description: 'Leads still in status new (not soft deleted), from every source and assignee',
  })
  newLeads!: number;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 0,
    description: 'Always 0 until quotations arrive in M4',
  })
  openQuotations!: number;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 0,
    description: 'Planned trip runs starting today or later (Pakistan date)',
  })
  upcomingTripRuns!: number;
}
