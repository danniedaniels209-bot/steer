import { ApiClient, NetworkUnavailable, sessionScope } from '../src/api/client';
import { LearnApi } from '../src/api/learn';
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
  const store = new SQLiteStore(new NodeSqlite(), () => `l_${++seq}`, () => '2026-11-19T12:00:00Z');
  await store.initialize();
  const scope = sessionScope(session);
  return { learn: new LearnApi(client, { store, scope }), store, scope, fetcher };
}

test('lists and creates study decks and cards with OfflineStore fallback', async () => {
  let online = true;
  const { learn } = await setup((url, init) => {
    if (!online) throw new NetworkUnavailable();
    if (url.endsWith('/v1/study/decks') && init?.method === 'POST') {
      return response(201, { id: 'd1', title: 'Biology' });
    }
    if (url.includes('/v1/study/cards/c1/review')) {
      return response(200, { next_interval_days: 4 });
    }
    return response(200, { decks: [{ id: 'd1', title: 'Biology' }], cards: [{ id: 'c1', deck_id: 'd1', front: 'Cell', back: 'Unit' }] });
  });

  await expect(learn.createDeck({ title: 'Biology', subject: 'Science' })).resolves.toMatchObject({ id: 'd1' });
  await expect(learn.listDecks()).resolves.toHaveLength(1);
  await expect(learn.reviewCard('c1', 4)).resolves.toEqual({ next_interval_days: 4 });

  online = false;
  await learn.createDeck({ id: 'd_off', title: 'Offline Chemistry' });
  await learn.createCard({ id: 'c_off', deck_id: 'd_off', front: 'H2O', back: 'Water' });
  await expect(learn.listDecks()).resolves.toEqual([{ id: 'd_off', title: 'Offline Chemistry' }]);
  await expect(learn.listCards('d_off')).resolves.toHaveLength(1);
});

test('manages learning goals, classroom shares, quizzes, gradebook and helpers', async () => {
  const { learn } = await setup((url, init) => {
    if (url.endsWith('/v1/education/goals') && init?.method === 'POST') return response(201, { id: 'g1', goal: 'Calculus' });
    if (url.endsWith('/v1/shares') && init?.method === 'POST') return response(201, { code: 'AB12CD', title: 'Bio Quiz' });
    if (url.endsWith('/v1/shares/AB12CD/join')) return response(200, { joined: true });
    if (url.endsWith('/v1/education/quizzes/q1/mark')) return response(200, { score_pct: 90, correct: 9, total: 10 });
    if (url.includes('/v1/education/release-grades?confirm=true')) return response(200, { ok: true });
    if (url.endsWith('/v1/education/lesson-plan')) return response(200, { ok: true, result: { outline: 'Cells' } });
    return response(200, { grades: [{ student_name: 'Student 1', assessment: 'Test 1', score: 18 }] });
  });

  await expect(learn.createGoal({ goal: 'Calculus', deadline: '2026-12-15' })).resolves.toMatchObject({ id: 'g1' });
  await expect(learn.createShare({ kind: 'quiz', title: 'Bio Quiz', join_rule: 'code' })).resolves.toMatchObject({
    code: 'AB12CD',
  });
  await expect(learn.joinShare('AB12CD', 'Student')).resolves.toEqual({ joined: true });
  await expect(learn.markQuiz('q1', { '1': 'A' })).resolves.toMatchObject({ score_pct: 90 });
  await expect(learn.getGradebook()).resolves.toHaveLength(1);
  await expect(learn.releaseGrades({ class_name: 'SS2' }, true)).resolves.toMatchObject({ ok: true });
  await expect(learn.generateLessonPlan({ subject: 'Biology', topic: 'Mitosis' })).resolves.toMatchObject({ ok: true });
});
