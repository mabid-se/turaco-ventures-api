import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Role } from '../src/auth/permissions.js';
import { configureApp } from '../src/common/setup-app.js';
import { testNumber } from './factories/public-content.factory.js';
import { signInAs, type SignedInAgent } from './helpers/auth-session.js';
import { createTestPrismaClient, resetDatabase } from './helpers/test-database.js';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 300_000 });

const PATH = '/api/v1/admin/trip-runs';
const OPTIONS = `${PATH}/staff-options`;
const ROLES: Role[] = ['super_admin', 'admin', 'sales', 'operations', 'accounts', 'customer'];
const WRITERS: Role[] = ['super_admin', 'operations'];
const STAFF: Role[] = ROLES.filter((role) => role !== 'customer');
const NOT_ELIGIBLE = 'Only active operations staff can be assigned';
const NOT_ASSIGNED = 'You are not assigned to this trip run';

/** Bilal is the `operations` agent; Omar and Sana are operations too; Zain is deactivated. */
type Person = Role | 'omar' | 'sana' | 'zain';
type StaffRow = { id: string; name: string; image: string | null; active: boolean };

const NAMES: Partial<Record<Person, string>> = {
  operations: 'Bilal Ahmed',
  omar: 'Omar Farooq',
  sana: 'Sana Malik',
  zain: 'Zain Ali',
  accounts: 'Hina Shah',
};

describe('M6-01b trip run staff (e2e)', () => {
  let app: INestApplication;
  const prisma = createTestPrismaClient();
  const agents = new Map<Person, SignedInAgent>();
  const ids = new Map<Person, string>();

  beforeAll(async () => {
    await resetDatabase(prisma);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    const people: Array<[Person, Role]> = [
      ...ROLES.map((role): [Role, Role] => [role, role]),
      ['omar', 'operations'],
      ['sana', 'operations'],
      ['zain', 'operations'],
    ];
    for (const [key, role] of people) {
      const signed = await signInAs(app, role, { name: NAMES[key] });
      agents.set(key, signed);
      const session = await signed.get('/api/auth/get-session').expect(200);
      ids.set(key, session.body.user.id as string);
    }
    await prisma.user.update({ where: { id: idOf('zain') }, data: { isActive: false } });
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  function agent(key: Person): SignedInAgent {
    const found = agents.get(key);
    if (found === undefined) {
      throw new Error(`No signed-in agent for ${key}`);
    }
    return found;
  }

  function idOf(key: Person): string {
    return ids.get(key) as string;
  }

  /** A run created by Bilal, with the given people already on its staff list. */
  async function createRun(staff: Person[] = ['operations'], archived = false): Promise<string> {
    const row = await prisma.tripRun.create({
      data: {
        number: testNumber('TR'),
        title: 'Hunza Valley',
        startDate: new Date('2027-02-01T00:00:00.000Z'),
        endDate: new Date('2027-02-05T00:00:00.000Z'),
        customerName: 'Ayesha Khan',
        peopleCount: 4,
        createdById: idOf('operations'),
        deletedAt: archived ? new Date() : null,
      },
    });
    for (const person of staff) {
      await prisma.tripRunStaff.create({
        data: { tripRunId: row.id, userId: idOf(person), addedById: idOf('super_admin') },
      });
    }
    return row.id;
  }

  function put(by: Person, runId: string, people: Person[]) {
    return agent(by)
      .put(`${PATH}/${runId}/staff`)
      .send({ userIds: people.map(idOf) });
  }

  function member(person: Person, active = true): StaffRow {
    return { id: idOf(person), name: NAMES[person] as string, image: null, active };
  }

  async function liveStaff(runId: string): Promise<string[]> {
    const rows = await prisma.tripRunStaff.findMany({
      where: { tripRunId: runId, deletedAt: null },
      select: { userId: true },
    });
    return rows.map((row) => row.userId).sort();
  }

  it('AC-1 assigns operations staff', async () => {
    const runId = await createRun();

    const res = await put('operations', runId, ['operations', 'omar']).expect(200);
    expect(res.body.id).toBe(runId);
    expect(res.body.staff).toEqual([member('operations'), member('omar')]);

    const detail = await agent('admin').get(`${PATH}/${runId}`).expect(200);
    expect(detail.body.staff).toEqual([member('operations'), member('omar')]);
    const list = await agent('accounts').get(PATH).expect(200);
    const row = list.body.data.find((item: { id: string }) => item.id === runId);
    expect(row.staff).toEqual([member('operations'), member('omar')]);
  });

  it('AC-2 replaces the list and keeps removed rows', async () => {
    const runId = await createRun(['operations', 'omar']);
    const omarRow = await prisma.tripRunStaff.findFirstOrThrow({
      where: { tripRunId: runId, userId: idOf('omar') },
    });

    const res = await put('super_admin', runId, ['omar', 'sana']).expect(200);
    expect(res.body.staff).toEqual([member('omar'), member('sana')]);
    const bilalRows = await prisma.tripRunStaff.findMany({
      where: { tripRunId: runId, userId: idOf('operations') },
    });
    expect(bilalRows).toHaveLength(1);
    expect(bilalRows[0]?.deletedAt).not.toBeNull();
    const omarNow = await prisma.tripRunStaff.findFirstOrThrow({
      where: { tripRunId: runId, userId: idOf('omar'), deletedAt: null },
    });
    expect(omarNow.id).toBe(omarRow.id);
    const sanaRow = await prisma.tripRunStaff.findFirstOrThrow({
      where: { tripRunId: runId, userId: idOf('sana') },
    });
    expect(sanaRow.addedById).toBe(idOf('super_admin'));

    const empty = await put('super_admin', runId, []).expect(200);
    expect(empty.body.staff).toEqual([]);
    expect(await liveStaff(runId)).toEqual([]);
    expect(await prisma.tripRunStaff.count({ where: { tripRunId: runId } })).toBe(3);
  });

  it('AC-3 refuses non-operations and inactive users; people already on stay', async () => {
    const runId = await createRun();
    for (const userId of [idOf('accounts'), idOf('zain'), randomUUID()]) {
      const res = await agent('operations')
        .put(`${PATH}/${runId}/staff`)
        .send({ userIds: [idOf('operations'), userId] })
        .expect(400);
      expect(res.body.message).toBe(NOT_ELIGIBLE);
    }
    expect(await liveStaff(runId)).toEqual([idOf('operations')]);

    // Zain was deactivated and Hina moved to accounts after they were put on the run.
    const older = await createRun(['operations', 'zain', 'accounts']);
    const kept = await put('operations', older, ['operations', 'zain', 'accounts', 'omar']).expect(
      200,
    );
    expect(kept.body.staff).toEqual([
      member('operations'),
      member('accounts', false),
      member('omar'),
      member('zain', false),
    ]);
  });

  it('AC-4 only people on the run change its list', async () => {
    const runId = await createRun(['omar']);
    const refused = await put('operations', runId, ['operations']).expect(403);
    expect(refused.body.message).toBe(NOT_ASSIGNED);
    expect(await liveStaff(runId)).toEqual([idOf('omar')]);

    const nobody = await createRun([]);
    await put('operations', nobody, ['operations']).expect(403);
    const res = await put('super_admin', nobody, ['operations']).expect(200);
    expect(res.body.staff).toEqual([member('operations')]);
  });

  it('bad ids, too many, repeats, missing and archived runs', async () => {
    const runId = await createRun();
    const send = (body: unknown) =>
      agent('operations')
        .put(`${PATH}/${runId}/staff`)
        .send(body as object);
    await send({}).expect(400);
    await send({ userIds: ['not-a-uuid'] }).expect(400);
    await send({ userIds: Array.from({ length: 21 }, () => randomUUID()) }).expect(400);
    await send({ userIds: [idOf('operations'), idOf('operations')] }).expect(400);
    expect(await liveStaff(runId)).toEqual([idOf('operations')]);

    const missing = await put('super_admin', randomUUID(), []).expect(404);
    expect(missing.body.message).toBe('Trip run not found');
    const archived = await createRun(['operations'], true);
    await put('super_admin', archived, []).expect(404);
    await agent('operations').get(`${PATH}/not-a-uuid`).expect(404);
  });

  it('two saves at once both succeed', async () => {
    // A few rounds, so the race between reading the list and adding to it shows up.
    for (let round = 0; round < 5; round += 1) {
      const runId = await createRun();
      const saves = Array.from({ length: 4 }, () =>
        put('super_admin', runId, ['operations', 'omar', 'sana']),
      );
      const responses = await Promise.all(saves);
      expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200]);
      expect(await liveStaff(runId)).toEqual(
        [idOf('operations'), idOf('omar'), idOf('sana')].sort(),
      );
    }
  });

  it('AC-7 staff options list active operations', async () => {
    // M6-01c AC-1 and AC-2: every staff role gets the same list.
    const expected = {
      data: (['operations', 'omar', 'sana'] as Person[]).map((person) => ({
        id: idOf(person),
        name: NAMES[person],
        image: null,
      })),
    };
    for (const role of STAFF) {
      const res = await agent(role).get(OPTIONS).expect(200);
      expect(res.body).toEqual(expected);
    }
  });

  it('each role allowed or forbidden', async () => {
    for (const role of ROLES) {
      const writes = WRITERS.includes(role);
      const runId = await createRun(role === 'operations' ? ['operations'] : []);
      const people: Person[] = role === 'operations' ? ['operations'] : [];
      await put(role, runId, people).expect(writes ? 200 : 403);
      // M6-01c: every staff role reads the options; only customers are refused.
      await agent(role)
        .get(OPTIONS)
        .expect(role === 'customer' ? 403 : 200);
    }
    const guest = request(app.getHttpServer());
    const runId = await createRun();
    await guest.put(`${PATH}/${runId}/staff`).send({ userIds: [] }).expect(401);
    await guest.get(OPTIONS).expect(401);
  });
});
