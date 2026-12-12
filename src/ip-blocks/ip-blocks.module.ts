import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { VisitsModule } from '../visits/visits.module.js';
import { AdminIpBlocksController } from './admin-ip-blocks.controller.js';
import { AdminRefusedRequestsController } from './admin-refused-requests.controller.js';
import { IpBlocksService } from './ip-blocks.service.js';
import { RefusalsService } from './refusals.service.js';

/**
 * M7-09 refused requests and IP blocks. `configureApp()` puts its middleware
 * right after the client-IP middleware, before every route.
 */
@Module({
  imports: [AuditModule, AuthModule, PrismaModule, VisitsModule],
  controllers: [AdminIpBlocksController, AdminRefusedRequestsController],
  providers: [IpBlocksService, RefusalsService],
  exports: [IpBlocksService, RefusalsService],
})
export class IpBlocksModule {}
