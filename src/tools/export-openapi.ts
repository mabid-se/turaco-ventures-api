import { writeFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { buildOpenApiDocument } from '../common/swagger.js';

async function run() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api/v1');
  writeFileSync('openapi.json', JSON.stringify(buildOpenApiDocument(app), null, 2) + '\n');
  await app.close();
}

void run();
