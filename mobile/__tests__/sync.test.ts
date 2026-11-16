import { randomUUID } from 'node:crypto';
import { NetworkUnavailable, SessionChanged } from '../src/api/client';
import type { SyncPull, SyncPush, SyncWrite } from '../src/api/types';
import { SQLiteStore } from '../src/offline/store';
import { SyncEngine, type SyncTransport } from '../src/offline/sync';
import { deferred, eventually, NodeSqlite } from './helpers';

const scope = 'server-and-owner';
const empty = (cursor = 0): SyncPull => ({ since: 0, changes: [], latest_seq: cursor,
  next_since: cursor, has_more: false, tables: ['tasks'] });
const acknowledgement = (writes: SyncWrite[], version = 1): SyncPush => ({
  applied: writes.length, latest_seq: 500, results: writes.map((write) => ({ table: write.table, row_id: write.row_id,
    op: write.op, status: 'applied', version, seq: 500, payload: write.payload })),
});
let store: SQLiteStore;
beforeEach(async () => { store = new SQLiteStore(new NodeSqlite(), randomUUID); await store.initialize(); });
afterEach(async () => { await store.close(); });

test('push latest_seq never skips unseen pull pages', async () => {
  await store.queue(scope, { table: 'tasks', rowId: 'mine', op: 'upsert', payload: { title: 'Mine' } });
  const pull = jest.fn(async (since: number): Promise<SyncPull> => since === 0 ? {
    ...empty(1), has_more: true, latest_seq: 500,
    changes: [{ seq: 1, table: 'tasks', row_id: 'theirs', op: 'upsert', version: 1,
      payload: { id: 'theirs', title: 'Do not skip' }, client_id: null, updated_at: '2026-01-01T00:00:00Z' }],
  } : empty(500));
  const transport: SyncTransport = { scope, pull, push: jest.fn(async (_id, writes) => acknowledgement(writes)) };
  await new SyncEngine(scope, store, transport).run();
  expect(pull.mock.calls.map(([since]) => since)).toEqual([0, 1]);
  expect((await store.rows(scope, 'tasks')).some((row) => row.payload.title === 'Do not skip')).toBe(true);
  expect(await store.cursor(scope)).toBe(500);
});

test('offline push failure retains the queue for a successful later retry', async () => {
  await store.queue(scope, { table: 'tasks', rowId: 'mine', op: 'upsert', payload: { title: 'Mine' } });
  const push = jest.fn<Promise<SyncPush>, [string, SyncWrite[], string]>()
    .mockRejectedValueOnce(new NetworkUnavailable())
    .mockImplementation(async (_id, writes) => acknowledgement(writes));
  const engine = new SyncEngine(scope, store, { scope, pull: async () => empty(), push });
  await expect(engine.run()).rejects.toBeInstanceOf(NetworkUnavailable);
  expect(await store.pending(scope)).toHaveLength(1);
  await engine.run();
  expect(await store.pending(scope)).toEqual([]);
});

test('simultaneous foreground refreshes share one sync run', async () => {
  const gate = deferred<SyncPull>();
  const pull = jest.fn(async () => gate.promise);
  const engine = new SyncEngine(scope, store, { scope, pull, push: jest.fn() });
  const first = engine.run(); const second = engine.run();
  expect(first).toBe(second);
  await eventually(() => pull.mock.calls.length === 1);
  gate.resolve(empty());
  await Promise.all([first, second]);
  expect(pull).toHaveBeenCalledTimes(1);
});

test('sign-out while pull is in flight prevents applying the response', async () => {
  const gate = deferred<SyncPull>();
  const pull = jest.fn(async () => gate.promise);
  const transport: SyncTransport = { scope, pull, push: jest.fn() };
  const running = new SyncEngine(scope, store, transport).run();
  const assertion = expect(running).rejects.toBeInstanceOf(SessionChanged);
  await eventually(() => pull.mock.calls.length === 1);
  Object.assign(transport, { scope: null });
  gate.resolve(empty(999));
  await assertion;
  expect(await store.cursor(scope)).toBe(0);
});

test('a new edit during an in-flight push is sent in the next batch', async () => {
  const first = await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'First' } });
  const gate = deferred<SyncPush>();
  const push = jest.fn(async (_id: string, writes: SyncWrite[]): Promise<SyncPush> =>
    push.mock.calls.length === 1 ? gate.promise : acknowledgement(writes, 2));
  const engine = new SyncEngine(scope, store, { scope, push, pull: async () => empty(500) });
  const running = engine.run();
  await eventually(() => push.mock.calls.length === 1);
  await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'Second' } });
  gate.resolve(acknowledgement([{ table: first.table, row_id: first.rowId, op: first.op,
    payload: first.payload, updated_at: first.updatedAt, base_version: first.baseVersion }]));
  await running;
  expect(push).toHaveBeenCalledTimes(2);
  expect(push.mock.calls[1]?.[1]?.[0]?.payload.title).toBe('Second');
  expect(await store.pending(scope)).toEqual([]);
});

test('a non-advancing page is rejected without advancing the local cursor', async () => {
  const engine = new SyncEngine(scope, store, { scope, push: jest.fn(), pull: async () => ({ ...empty(), has_more: true }) });
  await expect(engine.run()).rejects.toThrow('cursor did not advance');
  expect(await store.cursor(scope)).toBe(0);
});
