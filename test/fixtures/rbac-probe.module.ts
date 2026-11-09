import { Controller, Get, Module, Patch, type Type } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthModule } from '../../src/auth/auth.module.js';
import type { SessionUser } from '../../src/auth/auth.types.js';
import { CurrentUser } from '../../src/auth/current-user.decorator.js';
import { RequirePermission } from '../../src/auth/require-permission.decorator.js';

/**
 * Test-only controllers with the same decorators a real admin or /me endpoint
 * uses. Only the guard tests import this module, so `openapi.json` (exported
 * from `AppModule`) never contains these probe paths.
 */

@ApiTags('RBAC probe')
@Controller('admin/__probe')
export class RbacAdminProbeController {
  @Get('staff')
  @RequirePermission('staff:update')
  staff(): { ok: boolean } {
    return { ok: true };
  }

  @Get('leads')
  @RequirePermission('leads:read')
  readLeads(): { ok: boolean } {
    return { ok: true };
  }

  @Patch('leads')
  @RequirePermission('leads:update')
  updateLeads(): { ok: boolean } {
    return { ok: true };
  }
}

@ApiTags('RBAC probe')
@Controller('me')
export class RbacMeProbeController {
  @Get('__probe')
  @RequirePermission('profile:read:own')
  me(@CurrentUser() user: SessionUser): SessionUser {
    // The query string is ignored on purpose: the session is the only source.
    return user;
  }
}

export const RBAC_PROBE_CONTROLLERS: Type[] = [RbacAdminProbeController, RbacMeProbeController];

@Module({ imports: [AuthModule], controllers: RBAC_PROBE_CONTROLLERS })
export class RbacProbeModule {}
