import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppConfigService } from './app-config.service.js';
import { parseEnv, resolveConfigMode } from './config.logic.js';

/**
 * Environment validation runs once, at startup. The OpenAPI export tool sets
 * `OPENAPI_EXPORT=true` before this module is loaded, so the export build does
 * not need a database; every other start is validated as a full runtime app.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: (env) => parseEnv(env, { mode: resolveConfigMode(env) }),
    }),
  ],
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}
