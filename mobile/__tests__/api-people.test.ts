import { ApiClient } from '../src/api/client';
import { peopleApi } from '../src/api/people';
import { MemoryVault, response, session } from './helpers';

const HEALTH = 'https://steer.example/v1/health';

function setup(handler: (url: string, init?: RequestInit) => Response) {
  const fetcher = jest.fn(async (url: string, init?: RequestInit) => url === HEALTH ? response(200, { status: 'ok' }) : handler(url, init));
  const api = new ApiClient(session.serverUrl, new MemoryVault(), fetcher as unknown as (input: string, init?: RequestInit) => Promise<Response>, false, { idleBeforeWakeMs: 0 });
  return { api, fetcher };
}

test('loads chats and message requests from separate server lists', async () => {
  const { api, fetcher } = setup((url) => response(200, url.endsWith('?requested=true') ? [] : [{ id: 'room-1', kind: 'direct', title: '', state: 'active', members: [] }]));
  await expect(peopleApi.conversations(api)).resolves.toHaveLength(1);
  await expect(peopleApi.conversations(api, true)).resolves.toEqual([]);
  expect(fetcher).toHaveBeenCalledWith(expect.stringContaining('/v1/people/conversations?requested=true'), expect.anything());
});

test('creates groups and sends direct messages only to the selected conversation', async () => {
  const { api, fetcher } = setup((url, init) => {
    if (url.endsWith('/v1/people/conversations') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body));
      return response(201, { id: 'space-room', kind: body.kind, title: body.title, members: [] });
    }
    if (url.endsWith('/v1/people/conversations/room%2Fone/messages') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body));
      return response(201, { id: 'message-1', conversation_id: 'room/one', user_id: 'owner', seq: 1, text: body.text, attachments: [] });
    }
    return response(200, {});
  });
  await expect(peopleApi.createGroup(api, 'Project group')).resolves.toMatchObject({ id: 'space-room', title: 'Project group' });
  await expect(peopleApi.sendMessage(api, 'room/one', 'Reviewed text')).resolves.toMatchObject({ text: 'Reviewed text' });
  const bodies = fetcher.mock.calls.filter(([, init]) => init?.method === 'POST').map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
  expect(bodies).toContainEqual({ kind: 'group', title: 'Project group', include_steer: false });
  expect(bodies).toContainEqual({ text: 'Reviewed text' });
});
