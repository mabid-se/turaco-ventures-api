<!-- The section numbers come from the first requirements document (shared: archive/); specs still use them. -->

## 4. Backend crash course (glossary)

You will meet these words constantly.

| Word                           | Plain-English meaning                                                                           | Example in this project                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------- | --------------------------------------- |
| **Endpoint**                   | A URL the frontend can call, with a method (GET read, POST create, PATCH update, DELETE remove) | `GET /api/v1/public/trips`              |
| **Controller**                 | The file that receives requests for one feature and hands them to a service                     | `TripsController`                       |
| **Service**                    | The file that holds the real logic and talks to the database                                    | `TripsService`                          |
| **Module**                     | A folder-level bundle: controller + service + related files for one feature                     | `TripsModule`                           |
| **DTO** (data transfer object) | A class describing what a request body must look like, with validation rules                    | `CreateLeadDto`                         |
| **Guard**                      | A gatekeeper that runs before a controller (is the user logged in? has the right role?)         | `RolesGuard`                            |
| **Pipe**                       | Converts or validates incoming data (for example turns "5" into the number 5)                   | `ValidationPipe`                        |
| **Prisma schema**              | One file listing all tables and how they link                                                   | `schema.prisma`                         |
| **Migration**                  | A saved database change (add table, add column) that can be applied anywhere                    | `prisma migrate dev`                    |
| **Seed**                       | A script that fills the database with starting data                                             | Roles, categories, demo trips           |
| **Foreign key**                | A column pointing to a row in another table                                                     | `quotation.lead_id` points to `lead.id` |
| **Soft delete**                | Marking a row as deleted instead of removing it, so history stays                               | `deleted_at` column                     |
| **Environment variable**       | A secret or setting kept outside the code                                                       | `DATABASE_URL`                          |
| **JWT/session**                | Proof that a user is logged in, sent with each request                                          | Cookie from Better Auth                 |
| **Idempotent**                 | Doing it twice gives the same result as once                                                    | Safe retries on a payment save          |

### 4.1 What happens when the frontend calls the API

```
Request arrives
  -> Guard: logged in? right role?          (reject with 401/403 if not)
  -> Pipe: is the body valid?               (reject with 400 if not)
  -> Controller method runs
  -> Service does the work, uses Prisma to read/write the database
  -> Response is sent back as JSON
```

### 4.2 A tiny example (read once, do not memorize)

```ts
// create-lead.dto.ts  - what the form must send
export class CreateLeadDto {
  @IsString() @MinLength(2) name: string;
  @IsString() phone: string;
  @IsOptional() @IsEmail() email?: string;
  @IsInt() @Min(1) adults: number;
}

// leads.controller.ts - the URL
@Controller('admin/leads')
export class LeadsController {
  constructor(private leads: LeadsService) {}

  @Post()
  @Roles('sales', 'super_admin')
  create(@Body() dto: CreateLeadDto) {
    return this.leads.create(dto);
  }
}

// leads.service.ts - the logic
@Injectable()
export class LeadsService {
  constructor(private prisma: PrismaService) {}
  create(dto: CreateLeadDto) {
    return this.prisma.lead.create({ data: { ...dto, status: 'new' } });
  }
}
```

### 4.3 The recipe for every feature (use it 30 times)

1. **Write the spec** (`docs/specs/<milestone>/<id>.spec.md`, section 17) and get it approved. No spec, no work.
2. **Write failing tests first** (section 16.2): pure logic tests, then an HTTP test per endpoint and role. Run them and watch them fail for the right reason.
3. Add the table(s) to `schema.prisma`, run a migration (the failing database tests now have something to run against).
4. Create a Nest module folder: `module`, `controller`, `service`, `dto/` (plus a pure `*.logic.ts` file if there are rules or calculations).
5. Write DTOs with validation.
6. Write the minimum service methods to pass the tests (create, list, get, update, archive).
7. Write controller routes; add `@Roles(...)` and Swagger decorators.
8. Refactor with tests green, then look at the routes once in the Swagger page (`/api/docs`).
9. Run `npm run lint`, `npm run typecheck`, `npm test`; export `openapi.json`; tell the frontend to regenerate the client.
