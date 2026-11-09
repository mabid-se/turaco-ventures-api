import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { shouldExposeAuthDocs } from '../auth/auth.logic.js';
import { AppConfigService } from '../config/app-config.service.js';

/** Public docs paths. They sit outside the `/api/v1` business prefix on purpose. */
export const SWAGGER_UI_PATH = 'api/docs';
export const SWAGGER_JSON_PATH = 'api/docs-json';

/** Better Auth's generated schema endpoint, mounted by the auth handler. */
export const AUTH_OPENAPI_PATH = '/api/auth/open-api/generate-schema';

/**
 * The cookie Better Auth sets. The browser sends it automatically through the
 * web's rewrites; in production it carries the `__Secure-` prefix.
 */
export const SESSION_COOKIE_SCHEME = 'better-auth-session';
export const SESSION_COOKIE_NAME = 'better-auth.session_token';

/** True for the two docs pages (not their static asset files). */
export function isSwaggerPage(path: string): boolean {
  return (
    path === `/${SWAGGER_UI_PATH}` ||
    path === `/${SWAGGER_UI_PATH}/` ||
    path === `/${SWAGGER_JSON_PATH}`
  );
}

/**
 * One place that builds the OpenAPI document, so the Swagger UI, the JSON route
 * and the export tool can never drift apart. Call it after `setGlobalPrefix`,
 * because the generated paths include the prefix.
 */
export function buildOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Turaco API')
    .setDescription('REST API for Turaco Ventures')
    .setVersion('1.0')
    .addCookieAuth(
      SESSION_COOKIE_NAME,
      {
        type: 'apiKey',
        in: 'cookie',
        name: SESSION_COOKIE_NAME,
        description: 'Better Auth session cookie (set by /api/auth/sign-in/*)',
      },
      SESSION_COOKIE_SCHEME,
    )
    .build();
  return SwaggerModule.createDocument(app, config);
}

/** Serves Swagger UI at `/api/docs` and the raw document at `/api/docs-json`. */
export function configureSwagger(app: INestApplication): void {
  const config = app.get(AppConfigService);
  const urls = [{ url: `/${SWAGGER_JSON_PATH}`, name: 'Business API' }];
  if (shouldExposeAuthDocs(config.nodeEnv)) {
    urls.push({ url: AUTH_OPENAPI_PATH, name: 'Auth' });
  }

  SwaggerModule.setup(SWAGGER_UI_PATH, app, buildOpenApiDocument(app), {
    jsonDocumentUrl: SWAGGER_JSON_PATH,
    // The source dropdown is hidden by default; show it only when Auth is listed.
    explorer: shouldExposeAuthDocs(config.nodeEnv),
    swaggerOptions: { urls },
  });
}
