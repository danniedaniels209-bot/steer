import { ApiClient, NetworkUnavailable, sessionScope } from '../src/api/client';
import { PlanApi, createBlock, emptyPlan, taskPriority, validatePlan } from '../src/api/plan';
import { SQLiteStore } from '../src/offline/store';
import { MemoryVault, NodeSqlite, response, session } from './helpers';

const HEALTH = 'https://steer.example/v1/health';

async function setup(handler: (url: string, init?: RequestInit) => Response) {
  const fetcher = jest.fn(async (url: string, init?: RequestInit) =>
    url === HEALTH ? response(200, { status: 'ok' }) : handler(url, init),
  );
  const client = new ApiClient(
    session.serverUrl,
    new MemoryVault(),
    fetcher as unknown as (input: string, init?: RequestInit) => Promise<Response>,
  );
  let seq = 0;
  const store = new SQLiteStore(new NodeSqlite(), () => `p_${++seq}`, () => '2026-11-19T12:00:00Z');
  await store.initialize();
  const scope = sessionScope(session);
  return { plan: new PlanApi(client, { store, scope }), store, scope };
}

test('creates and completes tasks, calendar events, and habits with OfflineStore fallback', async () => {
  let online = false;
  const { plan } = await setup((url) => {
    if (!online) throw new NetworkUnavailable();
    if (url.endsWith('/v1/habits/stats')) return response(200, { completed_this_period: 5, best_current_streak: 5 });
    return response(200, {});
  });

  // Offline queueing into tasks, calendar, habits, and habit_logs
  await plan.createTask({ id: 't1', title: 'Prepare inventory sheet' });
  await plan.completeTask('t1');
  const tasks = await plan.listTasks();
  expect(tasks).toHaveLength(1);
  expect(tasks[0]?.status).toBe('done');

  await plan.createEvent({
    id: 'ev1',
    title: 'Supplier meeting',
    starts_at: '2026-11-20T09:00:00Z',
    ends_at: '2026-11-20T10:00:00Z',
  });
  await expect(plan.listEvents()).resolves.toHaveLength(1);
  await expect(plan.getEvent('ev1')).resolves.toMatchObject({ title: 'Supplier meeting' });

  await plan.createHabit({ id: 'h1', title: 'Morning review', cadence: 'daily' });
  await plan.logHabit('h1', 'hl1');
  await expect(plan.listHabits()).resolves.toHaveLength(1);

  online = true;
  await expect(plan.habitStats()).resolves.toMatchObject({ best_current_streak: 5 });
});

test('manages trips, schedules, opportunities and re-exports pure dayplan model validation', async () => {
  const { plan } = await setup((url, init) => {
    if (url.endsWith('/v1/travel/trips') && init?.method === 'POST') {
      return response(201, { id: 'tr1', title: 'Abuja trip', destination: 'Abuja', start_date: '2026-12-01' });
    }
    if (url.endsWith('/v1/travel/trips/tr1/packing/generate')) return response(200, { generated: true });
    if (url.endsWith('/v1/opportunities/op1/status')) return response(200, { status: 'saved' });
    return response(200, { opportunities: [{ id: 'op1', title: 'Grant' }], schedules: [{ id: 's1', title: 'Daily brief' }] });
  });

  await expect(
    plan.createTrip({ title: 'Abuja trip', destination: 'Abuja', start_date: '2026-12-01' }),
  ).resolves.toMatchObject({ id: 'tr1' });
  await expect(plan.generatePackingList('tr1')).resolves.toEqual({ generated: true });
  await expect(plan.listSchedules()).resolves.toHaveLength(1);
  await expect(plan.listOpportunities()).resolves.toHaveLength(1);
  await expect(plan.updateOpportunityStatus('op1', 'saved')).resolves.toEqual({ status: 'saved' });

  const dp = emptyPlan('2026-11-19', '2026-11-19T08:00:00Z');
  dp.blocks.push(createBlock({ title: 'Focus block', startMinute: 540, durationMinutes: 60 }, 'b1'));
  expect(validatePlan(dp)).toEqual([]);
});

test('task priority words become the 1-3 the engine accepts (a word was refused)', () => {
  expect([taskPriority('low'), taskPriority('medium'), taskPriority('high'), taskPriority('urgent'), taskPriority(7), taskPriority(undefined)]).toEqual([3, 2, 1, 1, 3, undefined]);  // 1 is high on the server
});

test('free time asks for a real window (the engine requires start and end)', async () => {
  let asked = '';
  const { plan } = await setup((url) => { asked = url; return response(200, { free_slots: [] }); });
  await expect(plan.findFreeSlots()).resolves.toEqual({ free_slots: [] });
  expect(asked).toMatch(/\/v1\/calendar\/free\?start_at=.+&end_at=.+&min_minutes=30/);
});

test('opportunities are fetched for every status so Saved, Applied and Dismissed can show', async () => {
  let asked = '';
  const { plan } = await setup((url) => { asked = url; return response(200, []); });
  await plan.listOpportunities();
  expect(asked).toContain('/v1/opportunities?status=all');
});
