import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Public docs paths. They sit outside the `/api/v1` business prefix on purpose. */
export const SWAGGER_UI_PATH = 'api/docs';
export const SWAGGER_JSON_PATH = 'api/docs-json';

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
    .build();
  return SwaggerModule.createDocument(app, config);
}

/** Serves Swagger UI at `/api/docs` and the raw document at `/api/docs-json`. */
export function configureSwagger(app: INestApplication): void {
  SwaggerModule.setup(SWAGGER_UI_PATH, app, buildOpenApiDocument(app), {
    jsonDocumentUrl: SWAGGER_JSON_PATH,
  });
}
