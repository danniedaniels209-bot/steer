import { ApiClient, NetworkUnavailable, sessionScope } from '../src/api/client';
import { MakeApi } from '../src/api/make';
import { NAIRA } from '../src/api/shop';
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
  const store = new SQLiteStore(new NodeSqlite(), () => `mk_${++seq}`, () => '2026-11-19T12:00:00Z');
  await store.initialize();
  const scope = sessionScope(session);
  return { make: new MakeApi(client, { store, scope }), store, scope, fetcher };
}

test('runs content helpers, templates with Naira default, documents library and offline draft fallback', async () => {
  let online = true;
  const { make, store, scope, fetcher } = await setup((url, init) => {
    if (!online) throw new NetworkUnavailable();
    if (url.endsWith('/v1/content/repurpose')) return response(200, { ok: true, result: { draft: 'Post' } });
    if (url.includes('/v1/content/publish?confirm=true')) return response(200, { ok: true });
    if (url.endsWith('/v1/templates/Invoice/fill')) {
      const body = JSON.parse(String(init?.body));
      return response(201, { id: 'td1', currency: body.values.currency });
    }
    if (url.endsWith('/v1/documents') && init?.method === 'POST') {
      return response(201, { id: 'doc1', filename: 'Notes.txt' });
    }
    if (url.includes('/v1/documents/search')) {
      return response(200, { results: [{ id: 'doc1', filename: 'Notes.txt' }] });
    }
    return response(200, { documents: [{ id: 'doc1', filename: 'Notes.txt' }] });
  });

  await expect(make.repurposeContent({ text: 'Article', voice: 'professional' })).resolves.toMatchObject({ ok: true });
  await expect(make.publishContent({ text: 'Hello' }, true)).resolves.toMatchObject({ ok: true });
  const filled = await make.fillTemplate('Invoice', { client_name: 'Acme', total: 45000 });
  expect(filled).toMatchObject({ id: 'td1', currency: NAIRA });

  await expect(make.createDocumentRecord({ filename: 'Notes.txt', content: 'Study notes' })).resolves.toMatchObject({
    id: 'doc1',
  });
  await expect(make.searchDocuments('Notes')).resolves.toHaveLength(1);

  await store.queue(scope, {
    table: 'drafts',
    rowId: 'dr1',
    op: 'upsert',
    payload: { id: 'dr1', title: 'Saved post draft', status: 'draft' },
  });
  online = false;
  await expect(make.listOrFallbackDrafts()).resolves.toEqual([
    { id: 'dr1', title: 'Saved post draft', status: 'draft' },
  ]);
  expect(fetcher).toHaveBeenCalled();
});
