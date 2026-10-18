import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppConfigService } from './app-config.service.js';
import { parseEnv } from './config.logic.js';
import type { ConfigMode } from './config.types.js';

/**
 * npm sets `npm_lifecycle_event` to the script being run. The OpenAPI export
 * tool needs no database, so it is validated in a relaxed mode. M0-05 replaces
 * this heuristic with an explicit flag when it reworks the export script.
 */
const OPENAPI_EXPORT_SCRIPT = 'openapi:export';

function resolveMode(env: Record<string, unknown>): ConfigMode {
  return env.npm_lifecycle_event === OPENAPI_EXPORT_SCRIPT ? 'openapi-export' : 'runtime';
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: (env) => parseEnv(env, { mode: resolveMode(env) }),
    }),
  ],
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}
