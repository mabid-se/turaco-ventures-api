import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { HealthResponseDto } from './dto/health-response.dto.js';
import type { LivenessResponseDto } from './dto/liveness-response.dto.js';
import { buildHealthyHealthResponse } from './health.logic.js';

/**
 * Answers one question for uptime monitors: can this instance reach its
 * database right now? `SELECT 1` is the cheapest read-only probe; it never
 * writes and never touches a business table.
 *
 * The client-facing 503 message comes from `messageForStatus`, so a driver
 * error (which can contain a connection string) can never reach the response.
 */
@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async check(): Promise<HealthResponseDto> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException();
    }

    return buildHealthyHealthResponse(new Date());
  }

  /**
   * Liveness only: the process is up and answering. It never queries the
   * database, so the host's health check and the uptime ping keep the API
   * awake without keeping the (free-tier) database awake.
   */
  live(): LivenessResponseDto {
    return { status: 'ok' };
  }
}
