import { randomUUID } from 'node:crypto';
import { unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SyncChange, SyncPull } from '../src/api/types';
import { SQLiteStore } from '../src/offline/store';
import { NodeSqlite } from './helpers';

const scope = 'https://steer.example|owner';
const change = (version = 1, title = 'Server task', updated_at = '2026-01-01T10:00:00Z'): SyncChange => ({
  seq: version, table: 'tasks', row_id: 'task', version, op: 'upsert', updated_at,
  payload: { id: 'task', title, status: 'open' }, client_id: null,
});
const page = (changes: SyncChange[], cursor = changes.at(-1)?.seq ?? 0): SyncPull => ({
  changes, next_since: cursor, latest_seq: cursor, since: 0, has_more: false, tables: ['tasks'],
});

let store: SQLiteStore;
let time: string;
beforeEach(async () => {
  time = '2026-01-01T11:00:00Z';
  store = new SQLiteStore(new NodeSqlite(), randomUUID, () => time);
  await store.initialize();
});
afterEach(async () => { await store.close(); });

test('offline edits coalesce while preserving their original server base version', async () => {
  await store.applyPull(scope, page([change(3)]));
  await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'First edit' } });
  time = '2026-01-01T12:00:00Z';
  const latest = await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'Final edit' } });
  expect((await store.pending(scope))).toEqual([latest]);
  expect(latest.baseVersion).toBe(3);
  expect((await store.rows(scope, 'tasks'))[0]?.payload.title).toBe('Final edit');
});

test('an old in-flight acknowledgement cannot delete a newer local edit', async () => {
  await store.applyPull(scope, page([change(1)]));
  const first = await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'First' } });
  const second = await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'Newer' } });
  await store.settle(scope, first, { table: 'tasks', row_id: 'task', op: 'upsert', status: 'applied',
    version: 2, seq: 8, payload: { id: 'task', title: 'First' } });
  const pending = await store.pending(scope);
  expect(pending[0]?.id).toBe(second.id);
  expect(pending[0]?.baseVersion).toBe(2);
  expect((await store.rows(scope, 'tasks'))[0]?.payload.title).toBe('Newer');
  expect(await store.cursor(scope)).toBe(1);
});

test('a later server write wins while archiving the pending local edit for recovery', async () => {
  await store.applyPull(scope, page([change(1)]));
  await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'Local' } });
  await store.applyPull(scope, page([change(2, 'Older remote', '2026-01-01T10:30:00Z')]));
  expect((await store.rows(scope, 'tasks'))[0]?.payload.title).toBe('Local');
  expect(await store.pending(scope)).toHaveLength(1);
  await store.applyPull(scope, page([change(3, 'Newest remote', '2026-01-01T13:00:00Z')]));
  expect((await store.rows(scope, 'tasks'))[0]?.payload.title).toBe('Newest remote');
  expect(await store.pending(scope)).toEqual([]);
  const conflicts = await store.conflicts(scope);
  expect(conflicts).toHaveLength(1);
  expect(conflicts[0]?.local.payload.title).toBe('Local');
  expect(conflicts[0]?.serverPayload.title).toBe('Newest remote');
  await store.applyPull(scope, page([change(1, 'Stale', '2026-01-01T14:00:00Z')], 4));
  expect((await store.rows(scope, 'tasks'))[0]?.payload.title).toBe('Newest remote');
});

test('server conflict tombstones preserve the draft; recovery copies instead of resurrecting the deleted row', async () => {
  await store.applyPull(scope, page([change()]));
  const sent = await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'Local' } });
  await store.settle(scope, sent, { table: 'tasks', row_id: 'task', op: 'upsert', status: 'conflict_server_wins',
    version: 2, seq: 9, server_payload: { id: 'task' }, server_deleted: true });
  expect(await store.rows(scope, 'tasks')).toEqual([]);
  expect(await store.pending(scope)).toEqual([]);
  expect((await store.row(scope, 'tasks', 'task'))?.deleted).toBe(true);
  const [conflict] = await store.conflicts(scope);
  expect(conflict?.serverDeleted).toBe(true);
  const restored = await store.restoreConflictAsCopy(scope, conflict!.id);
  expect(restored.rowId).not.toBe('task');
  expect(restored.baseVersion).toBe(0);
  expect(restored.payload.title).toBe('Local');
  expect((await store.row(scope, 'tasks', 'task'))?.deleted).toBe(true);
  expect(await store.pending(scope)).toEqual([restored]);
  expect(await store.conflicts(scope)).toEqual([]);
  await expect(store.restoreConflictAsCopy(scope, conflict!.id)).rejects.toThrow('no longer available');
});

test('a conflict response archives a newer in-flight edit instead of uploading it over the conflicting server value', async () => {
  await store.applyPull(scope, page([change()]));
  const sent = await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'First' } });
  const newer = await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'Latest local draft' } });
  await store.settle(scope, sent, { table: 'tasks', row_id: 'task', op: 'upsert', status: 'conflict_server_wins',
    version: 2, seq: 9, server_payload: { id: 'task', title: 'Other device' }, server_deleted: false });
  expect((await store.conflicts(scope))[0]?.local.id).toBe(newer.id);
  expect((await store.conflicts(scope))[0]?.local.payload.title).toBe('Latest local draft');
  expect((await store.row(scope, 'tasks', 'task'))?.payload.title).toBe('Other device');
  expect(await store.pending(scope)).toEqual([]);
});

test('conflict recovery and discard are scoped and a local deletion is never blindly replayed', async () => {
  await store.applyPull(scope, page([change()]));
  const sent = await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'delete', payload: {} });
  await store.settle(scope, sent, { table: 'tasks', row_id: 'task', op: 'delete', status: 'conflict_server_wins',
    version: 2, seq: 9, server_payload: { id: 'task', title: 'Keep server task' }, server_deleted: false });
  const [conflict] = await store.conflicts(scope);
  expect(await store.conflicts('other-account')).toEqual([]);
  await expect(store.restoreConflictAsCopy('other-account', conflict!.id)).rejects.toThrow('no longer available');
  await store.discardConflict('other-account', conflict!.id);
  await expect(store.restoreConflictAsCopy(scope, conflict!.id)).rejects.toThrow('records a deletion');
  expect(await store.pending(scope)).toEqual([]);
  expect(await store.conflicts(scope)).toHaveLength(1);
  await store.discardConflict(scope, conflict!.id);
  expect(await store.conflicts(scope)).toEqual([]);
});

test('a failed conflict archive rolls back before dropping the queued local edit', async () => {
  class FailingArchive extends NodeSqlite {
    override async runAsync(sql: string, ...params: (string | number | null)[]) {
      if (sql.includes('INSERT OR IGNORE INTO sync_conflicts')) throw new Error('Disk full');
      return super.runAsync(sql, ...params);
    }
  }
  await store.close();
  store = new SQLiteStore(new FailingArchive(), randomUUID);
  await store.initialize();
  await store.applyPull(scope, page([change()]));
  const sent = await store.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'Must survive' } });
  await expect(store.settle(scope, sent, { table: 'tasks', row_id: 'task', op: 'upsert', status: 'conflict_server_wins',
    version: 2, seq: 9, server_payload: { id: 'task', title: 'Server' }, server_deleted: false })).rejects.toThrow('Disk full');
  expect((await store.row(scope, 'tasks', 'task'))?.payload.title).toBe('Must survive');
  expect((await store.pending(scope))[0]?.id).toBe(sent.id);
});

test('archived drafts and server snapshots survive closing and reopening real SQLite', async () => {
  const filename = join(tmpdir(), `steer-conflict-test-${randomUUID()}.db`);
  let disk = new SQLiteStore(new NodeSqlite(filename), randomUUID);
  try {
    await disk.initialize();
    await disk.applyPull(scope, page([change()]));
    const sent = await disk.queue(scope, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'Recovered after restart' } });
    await disk.settle(scope, sent, { table: 'tasks', row_id: 'task', op: 'upsert', status: 'conflict_server_wins',
      version: 2, seq: 9, server_payload: { id: 'task', title: 'Other device' }, server_deleted: false });
    await disk.close();
    disk = new SQLiteStore(new NodeSqlite(filename), randomUUID);
    await disk.initialize();
    const [conflict] = await disk.conflicts(scope);
    expect(conflict?.local.payload.title).toBe('Recovered after restart');
    expect(conflict?.serverPayload.title).toBe('Other device');
    const restored = await disk.restoreConflictAsCopy(scope, conflict!.id, { title: 'Reviewed copy' });
    expect(restored.payload.title).toBe('Reviewed copy');
  } finally { await disk.close(); unlinkSync(filename); }
});

test('failed page application rolls back every row and the cursor together', async () => {
  const bad = { ...change(2), table: 'unknown_table' } as unknown as SyncChange;
  await expect(store.applyPull(scope, page([change(), bad]))).rejects.toThrow('Unsupported offline table');
  expect(await store.rows(scope, 'tasks')).toEqual([]);
  expect(await store.cursor(scope)).toBe(0);
});

test('account/server scopes isolate rows, mutations and cursors, including SQL metacharacters', async () => {
  const other = "https://other.example|owner'; DROP TABLE local_rows; --";
  await store.applyPull(scope, page([change(7)]));
  await store.queue(other, { table: 'tasks', rowId: 'task', op: 'upsert', payload: { title: 'Other account' } });
  expect((await store.rows(scope, 'tasks'))[0]?.payload.title).toBe('Server task');
  expect((await store.rows(other, 'tasks'))[0]?.payload.title).toBe('Other account');
  expect(await store.pending(scope)).toEqual([]);
  expect(await store.cursor(other)).toBe(0);
  expect(await store.cursor(scope)).toBe(7);
});

test('queued data, cursor and installation ID survive an actual SQLite reopen', async () => {
  const filename = join(tmpdir(), `steer-offline-test-${randomUUID()}.db`);
  let disk = new SQLiteStore(new NodeSqlite(filename), randomUUID);
  try {
    await disk.initialize();
    const id = await disk.clientId();
    await disk.applyPull(scope, page([change(5)]));
    const queued = await disk.queue(scope, { table: 'tasks', rowId: 'new-task', op: 'upsert', payload: { title: 'Saved offline' } });
    await disk.close();
    disk = new SQLiteStore(new NodeSqlite(filename), randomUUID);
    await disk.initialize();
    expect(await disk.clientId()).toBe(id);
    expect(await disk.cursor(scope)).toBe(5);
    expect((await disk.pending(scope))[0]?.id).toBe(queued.id);
    expect((await disk.rows(scope, 'tasks')).some((row) => row.payload.title === 'Saved offline')).toBe(true);
  } finally { await disk.close(); unlinkSync(filename); }
});
