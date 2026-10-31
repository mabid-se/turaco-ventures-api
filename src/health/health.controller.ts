import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthResponseDto } from './dto/health-response.dto.js';
import { LivenessResponseDto } from './dto/liveness-response.dto.js';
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

  @Get('live')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Check that the API process is up (no database query; for uptime pings)',
  })
  @ApiOkResponse({ description: 'API process is up', type: LivenessResponseDto })
  live(): LivenessResponseDto {
    return this.healthService.live();
  }
}
