import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { HealthResponseDto } from './dto/health-response.dto.js';
import { HealthService } from './health.service.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Check that the API and its database are healthy' })
  @ApiOkResponse({ description: 'API and database are healthy', type: HealthResponseDto })
  @ApiServiceUnavailableResponse({
    description: 'Database is not reachable (standard error shape)',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'integer', example: 503 },
        message: { type: 'string', example: 'Service unavailable' },
        errors: { type: 'array', items: { type: 'object' }, example: [] },
      },
    },
  })
  check(): Promise<HealthResponseDto> {
    return this.healthService.check();
  }
}
