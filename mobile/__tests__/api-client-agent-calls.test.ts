import { ApiClient } from '../src/api/client';
import type { AgentResult, PeopleCall } from '../src/api/types';
import { MemoryVault, response, session } from './helpers';

const result: AgentResult = {
  run_id: 'next-run', status: 'completed', output: 'Done', steps: 1, tool_calls: [], approvals: [], images: [],
  error: null, error_code: null, needs_input: false, question: null,
  plan: [{ text: 'Continue the job', status: 'done' }], parent_run_id: 'asking-run',
};
const call: PeopleCall = {
  id: 'call-1', conversation_id: 'room/one', user_id: session.user.id, media: 'audio', status: 'ringing',
  created_at: '2026-11-17T12:00:00Z', expires_at: '2026-11-17T12:00:45Z', started_at: null,
  ended_at: null, end_reason: null, participants: [{ user_id: 'u2', state: 'invited' }],
};

test('answerRun sends one encoded run ID and preserves question/plan run fields', async () => {
  const fetcher = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/v1/health')) return response(200, { ok: true });
    expect(url).toBe(`${session.serverUrl}/v1/agent/runs/asking%2Frun/answer`);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ answer: ['First', 'Second'] });
    return response(200, result);
  });
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  await expect(client.answerRun('asking/run', ['First', 'Second'])).resolves.toEqual(result);
});

test('startPeopleCall posts the selected active recipients to the existing signalling endpoint', async () => {
  const fetcher = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/v1/health')) return response(200, { ok: true });
    expect(url).toBe(`${session.serverUrl}/v1/people/conversations/room%2Fone/calls`);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ media: 'audio', participant_ids: ['u2'] });
    return response(201, call);
  });
  const client = new ApiClient(session.serverUrl, new MemoryVault(), fetcher);
  await expect(client.startPeopleCall('room/one', 'audio', ['u2'])).resolves.toEqual(call);
});
