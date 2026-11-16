import { ApiClient, ApiError } from '../src/api/client';
import { responseError } from '../src/api/errors';
import type { Approval } from '../src/api/types';
import { MemoryVault, response, session } from './helpers';

test('422 carries safe field hints without raw input, context or provider message reflection', async () => {
  const error = await responseError(response(422, { detail: [{ loc: ['body', 'email'], type: 'string_pattern_mismatch',
    input: 'secret-token', msg: 'secret-password rejected', ctx: { secret: 'secret-key' } }] }));
  expect(error).toBeInstanceOf(ApiError);
  expect(error.fieldErrors).toEqual([{ field: 'email', code: 'string_pattern_mismatch', message: 'Enter a valid value.' }]);
  expect(JSON.stringify(error)).not.toContain('secret');
  expect(error.message).not.toContain('secret');
});

test('unknown or oversized error shapes never expose upstream text', async () => {
  const error = await responseError(response(422, { detail: 'private-password rejected', password: 'private-password' }));
  expect(error.fieldErrors).toEqual([]);
  expect(JSON.stringify(error)).not.toContain('private-password');
  const upstream = response(502, { detail: 'credential=private-password' });
  const parse = jest.spyOn(upstream, 'json');
  expect((await responseError(upstream)).code).toBe('request_rejected');
  expect(parse).not.toHaveBeenCalled();
  const oversized = response(422, { detail: [{ loc: ['body', 'name'], type: 'missing', input: 'secret' }] });
  Object.defineProperty(oversized, 'headers', { value: new Headers({ 'Content-Length': '1000000' }) });
  const oversizedParse = jest.spyOn(oversized, 'json');
  expect((await responseError(oversized)).fieldErrors).toEqual([]);
  expect(oversizedParse).not.toHaveBeenCalled();
});

test('retry metadata and confirmation requirements survive without reflecting arbitrary confirmation text', async () => {
  const limited = response(429, { detail: { code: 'rate_limited', message: 'secret-token' } });
  Object.defineProperty(limited, 'headers', { value: new Headers({ 'Retry-After': '15' }) });
  expect(await responseError(limited)).toMatchObject({ code: 'rate_limited', retryAfterSeconds: 15 });
  const confirm = await responseError(response(428, { detail: { needs_confirmation: true, message: 'secret draft body' } }));
  expect(confirm.needsConfirmation).toBe(true);
  expect(confirm.code).toBe('confirmation_required');
  expect(JSON.stringify(confirm)).not.toContain('secret');
});

test('the authenticated client preserves safe errors for forms without clearing the account', async () => {
  const client = new ApiClient(session.serverUrl, new MemoryVault(), jest.fn(async () => response(422, {
    detail: [{ loc: ['body', 'title'], type: 'missing', input: { password: 'secret' } }],
  })));
  await expect(client.request('/v1/tasks', { method: 'POST', body: {} })).rejects.toMatchObject({
    code: 'invalid_input', fieldErrors: [{ field: 'title', message: 'This field is required.' }],
  });
  expect(client.currentSession?.user.id).toBe(session.user.id);
});

test('recent approvals includes executing and unknown and keeps decision ordering', async () => {
  const base = { id: 'running', status: 'executing', decided_at: '2026-11-16T09:00:00Z',
    created_at: '2026-11-15T09:00:00Z' } as Approval;
  const urls: string[] = [];
  const client = new ApiClient(session.serverUrl, new MemoryVault(), jest.fn(async (url: string) => {
    urls.push(url);
    if (url.endsWith('status=executed')) return response(200, [{ ...base, id: 'finished-while-fetching', status: 'executed' }]);
    if (url.endsWith('status=executing')) return response(200, [base, { ...base, id: 'finished-while-fetching' }]);
    if (url.endsWith('status=unknown')) return response(200, [{ ...base, id: 'uncertain', status: 'unknown', decided_at: '2026-11-16T10:00:00Z' }]);
    return response(200, []);
  }));
  const recent = await client.recentApprovals();
  expect(recent.map((row) => row.id)).toEqual(['uncertain', 'finished-while-fetching', 'running']);
  expect(recent.find((row) => row.id === 'finished-while-fetching')?.status).toBe('executed');
  expect(urls.some((url) => url.endsWith('status=executing'))).toBe(true);
  expect(urls.some((url) => url.endsWith('status=unknown'))).toBe(true);
});
