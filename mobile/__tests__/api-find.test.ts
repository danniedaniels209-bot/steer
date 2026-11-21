import { ApiClient } from '../src/api/client';
import { FindApi } from '../src/api/find';
import { MemoryVault, response, session } from './helpers';

const HEALTH = 'https://steer.example/v1/health';

function setup(handler: (url: string, init?: RequestInit) => Response) {
  const fetcher = jest.fn(async (url: string, init?: RequestInit) =>
    url === HEALTH ? response(200, { status: 'ok' }) : handler(url, init),
  );
  const client = new ApiClient(
    session.serverUrl,
    new MemoryVault(),
    fetcher as unknown as (input: string, init?: RequestInit) => Promise<Response>,
  );
  return { find: new FindApi(client), fetcher };
}

test('searches web, reads clean articles, saves articles to Documents, and runs lookups', async () => {
  const { find } = setup((url, init) => {
    if (url.includes('/v1/search?q=lagos&deep=true')) {
      return response(200, { results: [{ title: 'Lagos guide', url: 'https://example.com/lagos' }] });
    }
    if (url.includes('/v1/search/read')) {
      return response(200, { url: 'https://example.com/lagos', title: 'Lagos guide', text: 'Clean body' });
    }
    if (url.endsWith('/v1/documents') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body));
      return response(201, { id: 'd9', filename: body.filename });
    }
    if (url.endsWith('/v1/lookup/doi')) {
      return response(200, { ok: true, result: { citation: '10.1000/xyz' } });
    }
    return response(200, { ok: true });
  });

  const results = await find.searchWeb('lagos', true);
  expect(results).toHaveLength(1);
  const article = await find.readWebArticle('https://example.com/lagos');
  expect(article.text).toBe('Clean body');
  const saved = await find.saveArticleToDocuments(article);
  expect(saved.filename).toBe('Lagos guide.txt');
  await expect(find.verifyDoi('10.1000/xyz', 'apa')).resolves.toMatchObject({ ok: true });
});

test('computes working days, time zone conversions, and runs direct tools with confirmation flag', async () => {
  const { find } = setup((url, init) => {
    if (url.endsWith('/v1/time/working-days')) return response(200, { working_days: 10 });
    if (url.endsWith('/v1/time/add-working-days')) return response(200, { result: '2026-12-03' });
    if (url.endsWith('/v1/tools')) {
      return response(200, { tools: [{ name: 'add_working_days', engine: 'timeutil', description: 'Add working days' }] });
    }
    if (url.endsWith('/v1/tools/add_working_days/run')) {
      const body = JSON.parse(String(init?.body));
      return response(200, { executed: true, confirm: body.confirm, args: body.arguments });
    }
    return response(200, {});
  });

  await expect(find.workingDaysBetween('2026-11-19', '2026-12-03')).resolves.toEqual({ working_days: 10 });
  await expect(find.addWorkingDays('2026-11-19', 10)).resolves.toEqual({ result: '2026-12-03' });
  await expect(find.listTools()).resolves.toHaveLength(1);
  await expect(find.runTool('add_working_days', { start: '2026-11-19', n: 5 }, true)).resolves.toEqual({
    executed: true,
    confirm: true,
    args: { start: '2026-11-19', n: 5 },
  });
});
