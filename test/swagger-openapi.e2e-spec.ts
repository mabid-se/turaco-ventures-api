import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/common/setup-app.js';
import { AppConfigService } from './../src/config/app-config.service.js';
import type { NodeEnv } from './../src/config/config.types.js';

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

describe('Swagger UI and OpenAPI JSON (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  it('serves Swagger UI at /api/docs with the baseline security headers', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs').expect(200);

    expect(response.headers['content-type']).toContain('text/html');
    expect(response.text).toContain('swagger-ui');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toBeDefined();
  });

  it('serves the OpenAPI document at /api/docs-json with the /api/v1 prefix', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);

    expect(response.body.openapi).toBe('3.0.0');
    expect(response.body.info.title).toBe('Turaco API');
    expect(Object.keys(response.body.paths)).toContain('/api/v1/health');
  });

  it('keeps the regular API routes on the /api/v1 prefix', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.headers['content-security-policy']).toBeDefined();
  });

  it('AC-8 types the ten public nullable fields as string or number', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const schemas = response.body.components.schemas as Record<
      string,
      { properties: Record<string, { type?: string; nullable?: boolean }> }
    >;

    const expectedFields: Array<[string, string, string]> = [
      ['PublicDestinationListItemDto', 'coverImageUrl', 'string'],
      ['PublicHotelListItemDto', 'coverImageUrl', 'string'],
      ['PublicVehicleListItemDto', 'coverImageUrl', 'string'],
      ['PublicAttractionDto', 'imageUrl', 'string'],
      ['PublicDestinationDetailDto', 'bestSeason', 'string'],
      ['PublicHotelImageDto', 'caption', 'string'],
      ['PublicTripImageDto', 'caption', 'string'],
      ['PublicHotelListItemDto', 'starRating', 'number'],
      ['PublicDestinationDetailDto', 'latitude', 'number'],
      ['PublicDestinationDetailDto', 'longitude', 'number'],
    ];

    for (const [schemaName, field, type] of expectedFields) {
      expect(schemas[schemaName].properties[field]).toMatchObject({ type, nullable: true });
    }

    expect(schemas.PublicDestinationDetailDto.properties.travelTips).toMatchObject({
      type: 'array',
    });
    expect(schemas.PublicDestinationDetailDto.properties.seasonMonths).toMatchObject({
      type: 'array',
    });
    expect(schemas.PublicTripDayDto.properties.stops).toMatchObject({ type: 'array' });
  });

  it('AC-8 keeps every public response property a ref, an object with properties, or a primitive', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const schemas = response.body.components.schemas as Record<
      string,
      {
        properties?: Record<
          string,
          {
            type?: string;
            $ref?: string;
            properties?: Record<string, unknown>;
            allOf?: Array<{ $ref?: string }>;
          }
        >;
      }
    >;

    for (const [schemaName, schema] of Object.entries(schemas)) {
      if (!schemaName.startsWith('Public')) {
        continue;
      }

      for (const [field, property] of Object.entries(schema.properties ?? {})) {
        const hasRef =
          property.$ref !== undefined ||
          property.allOf?.some((entry) => entry.$ref !== undefined) === true;
        const isUnresolvedObject =
          property.type === 'object' && !hasRef && property.properties === undefined;

        expect(isUnresolvedObject, `${schemaName}.${field} must not be typed object`).toBe(false);
      }
    }
  });

  it('AC-9 documents the new card fields with nullable refs, types and examples', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const schemas = response.body.components.schemas as Record<
      string,
      {
        properties: Record<
          string,
          {
            type?: string;
            nullable?: boolean;
            example?: unknown;
            $ref?: string;
            allOf?: Array<{ $ref?: string }>;
          }
        >;
      }
    >;

    const trip = schemas.PublicTripListItemDto.properties;
    const destination = schemas.PublicDestinationListItemDto.properties;

    expect(trip.primaryDestination.nullable).toBe(true);
    expect(trip.primaryDestination.$ref ?? trip.primaryDestination.allOf?.[0]?.$ref).toBe(
      '#/components/schemas/PublicTripCardDestinationDto',
    );

    expect(trip.nextDeparture.nullable).toBe(true);
    expect(trip.nextDeparture.$ref ?? trip.nextDeparture.allOf?.[0]?.$ref).toBe(
      '#/components/schemas/PublicTripNextDepartureDto',
    );

    expect(trip.bestSeason).toMatchObject({
      type: 'string',
      nullable: true,
      example: expect.any(String),
    });
    expect(trip.cardNote).toMatchObject({
      type: 'string',
      nullable: true,
      example: expect.any(String),
    });
    expect(trip.savings).toMatchObject({
      type: 'number',
      nullable: true,
      example: expect.any(Number),
    });

    expect(destination.bestSeason).toMatchObject({
      type: 'string',
      nullable: true,
      example: expect.any(String),
    });
    expect(destination.tripCount).toMatchObject({
      type: 'number',
      example: expect.any(Number),
    });
  });

  it('AC-7 (M2-07) the dashboard operation and its integer fields are documented', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const operation = response.body.paths['/api/v1/admin/dashboard']?.get;

    expect(operation).toBeDefined();
    expect(operation.operationId).toBe('getAdminDashboard');
    expect(operation.tags).toEqual(['Admin dashboard']);
    expect(operation.security).toEqual([{ 'better-auth-session': [] }]);
    expect(Object.keys(operation.responses)).toEqual(expect.arrayContaining(['200', '401', '403']));

    const schema = response.body.components.schemas.AdminDashboardResponseDto;
    const fields = ['newLeads', 'openQuotations', 'upcomingTripRuns'];
    expect([...schema.required].sort()).toEqual(fields);
    for (const field of fields) {
      expect(schema.properties[field]).toMatchObject({ type: 'integer', minimum: 0 });
    }
  });

  it('echoes a request id and logs docs requests', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .set('x-request-id', 'docs-trace-1')
      .expect(200);

    expect(response.headers['x-request-id']).toBe('docs-trace-1');

    const line = log.mock.calls
      .map((call) => String(call[0]))
      .find((message) => message.includes('/api/docs-json'));
    expect(line).toBeDefined();
    expect(line).toContain('GET');
    expect(line).toContain('200');
    expect(line).toContain('requestId=docs-trace-1');
  });
});

/** The real config, except that it reports production (M7-05 AC-6). */
class ProductionConfig extends AppConfigService {
  override get nodeEnv(): NodeEnv {
    return 'production';
  }
}

describe('API docs in production (M7-05 AC-6)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AppConfigService)
      .useClass(ProductionConfig)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 404 for the Swagger UI and the OpenAPI JSON', async () => {
    for (const path of ['/api/docs', '/api/docs-json']) {
      const response = await request(app.getHttpServer()).get(path).expect(404);
      expect(response.body).toMatchObject({ statusCode: 404, message: 'Not found' });
    }
  });

  it('keeps the API itself answering', async () => {
    await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
  });
});
