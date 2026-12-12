import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AppConfigModule } from '../config/config.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdminVisitsController } from './admin-visits.controller.js';
import { GeoIpService } from './geoip.service.js';
import { PublicVisitsController } from './public-visits.controller.js';
import { VisitsService } from './visits.service.js';

/** M7-08 visitor log: the website's visit reports and the admin list. */
@Module({
  imports: [AppConfigModule, AuthModule, PrismaModule],
  controllers: [PublicVisitsController, AdminVisitsController],
  providers: [VisitsService, GeoIpService],
  // M7-09 looks up where refused requests come from.
  exports: [GeoIpService],
})
export class VisitsModule {}
