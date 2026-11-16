import { SYNC_TABLES, type JsonObject, type PushResult, type SyncPull, type SyncTable } from '../api/types';
import { Mutex } from '../lib/mutex';
import { mergeIncoming, type LocalRow, type PendingWrite } from './merge';
import { NearbyStore } from '../nearby/store';

type SqlValue = string | number | null;
export interface SqlConnection {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: SqlValue[]): Promise<{ changes: number; lastInsertRowId: number }>;
  getFirstAsync<T>(sql: string, ...params: SqlValue[]): Promise<T | null>;
  getAllAsync<T>(sql: string, ...params: SqlValue[]): Promise<T[]>;
}
export interface SqlDatabase extends SqlConnection {
  withExclusiveTransactionAsync(work: (transaction: SqlConnection) => Promise<void>): Promise<void>;
  closeAsync(): Promise<void>;
}

export interface OfflineStore {
  rows(scope: string, table: SyncTable): Promise<LocalRow[]>;
  row(scope: string, table: SyncTable, rowId: string): Promise<LocalRow | null>;
  queue(scope: string, input: { table: SyncTable; rowId: string; op: 'upsert' | 'delete'; payload: JsonObject }): Promise<PendingWrite>;
  pending(scope: string, limit?: number): Promise<PendingWrite[]>;
  cursor(scope: string): Promise<number>;
  clientId(): Promise<string>;
  applyPull(scope: string, page: SyncPull): Promise<void>;
  settle(scope: string, sent: PendingWrite, result: PushResult): Promise<void>;
  conflicts(scope: string): Promise<SyncConflict[]>;
  discardConflict(scope: string, id: string): Promise<void>;
  restoreConflictAsCopy(scope: string, id: string, reviewedPayload?: JsonObject): Promise<PendingWrite>;
}

export interface SyncConflict {
  id: string;
  local: PendingWrite;
  serverPayload: JsonObject;
  serverVersion: number;
  serverDeleted: boolean;
  createdAt: string;
}

interface ConflictRecord {
  id: string; local_write: string; server_payload: string;
  server_version: number; server_deleted: number; created_at: string;
}

interface RowRecord {
  table_name: SyncTable; row_id: string; payload: string; server_version: number;
  updated_at: string; deleted: number; mutation_id: string | null;
}
interface OutboxRecord {
  mutation_id: string; table_name: SyncTable; row_id: string; op: 'upsert' | 'delete';
  base_version: number; updated_at: string; payload: string;
}

function checkedTable(table: string): asserts table is SyncTable {
  if (!(SYNC_TABLES as readonly string[]).includes(table)) throw new Error('Unsupported offline table');
}

function fromRecord(row: RowRecord): LocalRow {
  return { table: row.table_name, rowId: row.row_id, payload: JSON.parse(row.payload) as JsonObject,
    version: row.server_version, updatedAt: row.updated_at, deleted: !!row.deleted, mutationId: row.mutation_id };
}

/** JSON row mirrors preserve every wire field without copying backend-specific SQL column types. */
export class SQLiteStore implements OfflineStore {
  async nearby(scope: string): Promise<NearbyStore> {
    const store = new NearbyStore(this.db, scope);
    await store.initialize();
    return store;
  }
  private readonly mutex = new Mutex();

  constructor(private readonly db: SqlDatabase, private readonly newId: () => string,
    private readonly now: () => string = () => new Date().toISOString()) {}

  async initialize(): Promise<void> {
    await this.mutex.run(async () => {
      const version = await this.db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
      if ((version?.user_version ?? 0) > 1) throw new Error('This local database requires a newer app version');
      await this.db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS local_rows (
          scope TEXT NOT NULL, table_name TEXT NOT NULL, row_id TEXT NOT NULL,
          payload TEXT NOT NULL, server_version INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, mutation_id TEXT,
          PRIMARY KEY (scope, table_name, row_id)
        );
        CREATE TABLE IF NOT EXISTS sync_outbox (
          queue_seq INTEGER PRIMARY KEY AUTOINCREMENT, mutation_id TEXT UNIQUE NOT NULL, scope TEXT NOT NULL,
          table_name TEXT NOT NULL, row_id TEXT NOT NULL, op TEXT NOT NULL,
          base_version INTEGER NOT NULL, updated_at TEXT NOT NULL, payload TEXT NOT NULL,
          UNIQUE (scope, table_name, row_id)
        );
        CREATE TABLE IF NOT EXISTS sync_cursors (scope TEXT PRIMARY KEY NOT NULL, seq INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS installation (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS sync_conflicts (
          id TEXT PRIMARY KEY NOT NULL, scope TEXT NOT NULL, mutation_id TEXT NOT NULL,
          local_write TEXT NOT NULL, server_payload TEXT NOT NULL, server_version INTEGER NOT NULL,
          server_deleted INTEGER NOT NULL, created_at TEXT NOT NULL,
          UNIQUE(scope, mutation_id, server_version)
        );
        CREATE INDEX IF NOT EXISTS conflicts_scope ON sync_conflicts(scope, created_at);
        CREATE INDEX IF NOT EXISTS local_rows_lookup ON local_rows (scope, table_name, deleted);
        CREATE INDEX IF NOT EXISTS outbox_scope ON sync_outbox (scope, updated_at);
        PRAGMA user_version = 1;
      `);
    });
  }

  private async readRow(db: SqlConnection, scope: string, table: SyncTable, rowId: string): Promise<LocalRow | null> {
    const record = await db.getFirstAsync<RowRecord>(
      'SELECT * FROM local_rows WHERE scope = ? AND table_name = ? AND row_id = ?', scope, table, rowId);
    return record ? fromRecord(record) : null;
  }

  private async saveRow(db: SqlConnection, scope: string, row: LocalRow): Promise<void> {
    await db.runAsync(`INSERT INTO local_rows
      (scope,table_name,row_id,payload,server_version,updated_at,deleted,mutation_id) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(scope,table_name,row_id) DO UPDATE SET payload=excluded.payload,
      server_version=excluded.server_version,updated_at=excluded.updated_at,deleted=excluded.deleted,mutation_id=excluded.mutation_id`,
    scope, row.table, row.rowId, JSON.stringify(row.payload), row.version, row.updatedAt, Number(row.deleted), row.mutationId);
  }

  rows(scope: string, table: SyncTable): Promise<LocalRow[]> {
    checkedTable(table);
    return this.mutex.run(async () => (await this.db.getAllAsync<RowRecord>(
      'SELECT * FROM local_rows WHERE scope = ? AND table_name = ? AND deleted = 0 ORDER BY updated_at DESC, row_id',
      scope, table)).map(fromRecord));
  }

  row(scope: string, table: SyncTable, rowId: string): Promise<LocalRow | null> {
    checkedTable(table);
    return this.mutex.run(() => this.readRow(this.db, scope, table, rowId));
  }

  async queue(scope: string, input: { table: SyncTable; rowId: string; op: 'upsert' | 'delete'; payload: JsonObject }): Promise<PendingWrite> {
    checkedTable(input.table);
    if (!scope || !input.rowId) throw new Error('A signed-in scope and stable row ID are required');
    const id = this.newId();
    const updatedAt = this.now();
    let pending!: PendingWrite;
    await this.mutex.run(() => this.db.withExclusiveTransactionAsync(async (tx) => {
      const existing = await this.readRow(tx, scope, input.table, input.rowId);
      // Coalesce unsent edits to one durable mutation per row. In-flight snapshots retain their own ID.
      const old = await tx.getFirstAsync<{ base_version: number }>(
        'SELECT base_version FROM sync_outbox WHERE scope = ? AND table_name = ? AND row_id = ?', scope, input.table, input.rowId);
      pending = { id, table: input.table, rowId: input.rowId, op: input.op,
        baseVersion: old?.base_version ?? existing?.version ?? 0, updatedAt,
        payload: input.op === 'delete' ? { id: input.rowId } : { ...existing?.payload, ...input.payload, id: input.rowId } };
      await tx.runAsync(`INSERT INTO sync_outbox
        (mutation_id,scope,table_name,row_id,op,base_version,updated_at,payload) VALUES (?,?,?,?,?,?,?,?)
        ON CONFLICT(scope,table_name,row_id) DO UPDATE SET mutation_id=excluded.mutation_id,
        op=excluded.op,updated_at=excluded.updated_at,payload=excluded.payload`,
      id, scope, input.table, input.rowId, input.op, pending.baseVersion, updatedAt, JSON.stringify(pending.payload));
      await this.saveRow(tx, scope, { table: input.table, rowId: input.rowId, payload: pending.payload,
        version: existing?.version ?? 0, updatedAt, deleted: input.op === 'delete', mutationId: id });
    }));
    return pending;
  }

  pending(scope: string, limit = 100): Promise<PendingWrite[]> {
    return this.mutex.run(async () => (await this.db.getAllAsync<OutboxRecord>(
      'SELECT * FROM sync_outbox WHERE scope = ? ORDER BY queue_seq LIMIT ?', scope, limit))
      .map((r) => ({ id: r.mutation_id, table: r.table_name, rowId: r.row_id, op: r.op,
        baseVersion: r.base_version, updatedAt: r.updated_at, payload: JSON.parse(r.payload) as JsonObject })));
  }

  cursor(scope: string): Promise<number> {
    return this.mutex.run(async () => (await this.db.getFirstAsync<{ seq: number }>(
      'SELECT seq FROM sync_cursors WHERE scope = ?', scope))?.seq ?? 0);
  }

  clientId(): Promise<string> {
    return this.mutex.run(async () => {
      await this.db.runAsync("INSERT OR IGNORE INTO installation (key,value) VALUES ('client_id',?)", this.newId());
      return (await this.db.getFirstAsync<{ value: string }>("SELECT value FROM installation WHERE key='client_id'"))!.value;
    });
  }

  async applyPull(scope: string, page: SyncPull): Promise<void> {
    // A page and its cursor commit together; a crash replays a whole page safely.
    await this.mutex.run(() => this.db.withExclusiveTransactionAsync(async (tx) => {
      for (const change of page.changes) {
        checkedTable(change.table);
        const local = await this.readRow(tx, scope, change.table, change.row_id);
        const merged = mergeIncoming(local, change);
        if (!merged.mutationId && local?.mutationId) {
          await this.archiveConflict(tx, scope, local, change.payload, change.version, change.op === 'delete');
          await tx.runAsync('DELETE FROM sync_outbox WHERE scope = ? AND mutation_id = ?', scope, local.mutationId);
        }
        await this.saveRow(tx, scope, merged);
      }
      await tx.runAsync(`INSERT INTO sync_cursors(scope,seq) VALUES (?,?)
        ON CONFLICT(scope) DO UPDATE SET seq=MAX(seq,excluded.seq)`, scope, page.next_since);
    }));
  }

  async settle(scope: string, sent: PendingWrite, result: PushResult): Promise<void> {
    await this.mutex.run(() => this.db.withExclusiveTransactionAsync(async (tx) => {
      const current = await this.readRow(tx, scope, sent.table, sent.rowId);
      if (!current) return;
      if (result.status === 'conflict_server_wins') {
        const payload = result.server_payload;
        const deleted = result.server_deleted ?? (!!payload && Object.keys(payload).every((key) => key === 'id'));
        if (!deleted && !payload) throw new Error('Sync response omitted the authoritative row');
        // Preserve the latest local edit, including one queued while the rejected request was in flight.
        // A stale acknowledgement must not roll back a newer pulled version.
        if (result.version < current.version) return;
        await this.archiveConflict(tx, scope, current, payload ?? { id: sent.rowId }, result.version, deleted, sent);
        await this.saveRow(tx, scope, { ...current, payload: payload ?? { id: sent.rowId },
          version: result.version, deleted, mutationId: null });
        await tx.runAsync('DELETE FROM sync_outbox WHERE scope=? AND table_name=? AND row_id=?', scope, sent.table, sent.rowId);
        return;
      }
      if (current.mutationId !== sent.id) {
        // A newer edit was queued while this request was in flight. Acknowledge only its base version.
        await this.saveRow(tx, scope, { ...current, version: Math.max(current.version, result.version) });
        await tx.runAsync(`UPDATE sync_outbox SET base_version = MAX(base_version,?)
          WHERE scope = ? AND table_name = ? AND row_id = ?`, result.version, scope, sent.table, sent.rowId);
        return;
      }
      const payload = result.payload;
      const deleted = sent.op === 'delete';
      if (!deleted && !payload) throw new Error('Sync response omitted the authoritative row');
      await this.saveRow(tx, scope, {
        ...current, payload: payload ?? { id: sent.rowId }, version: result.version,
        deleted, mutationId: null,
      });
      await tx.runAsync('DELETE FROM sync_outbox WHERE scope = ? AND mutation_id = ?', scope, sent.id);
      // Never advance the pull cursor to the push response's latest_seq: unseen server changes may precede it.
    }));
  }

  private async archiveConflict(tx: SqlConnection, scope: string, row: LocalRow, serverPayload: JsonObject,
    serverVersion: number, serverDeleted: boolean, fallback?: PendingWrite): Promise<void> {
    const pending = row.mutationId ? await tx.getFirstAsync<OutboxRecord>(
      'SELECT * FROM sync_outbox WHERE scope=? AND mutation_id=?', scope, row.mutationId) : null;
    const local: PendingWrite | undefined = pending ? { id: pending.mutation_id, table: pending.table_name,
      rowId: pending.row_id, op: pending.op, baseVersion: pending.base_version,
      updatedAt: pending.updated_at, payload: JSON.parse(pending.payload) as JsonObject } : fallback;
    if (!local) return;
    await tx.runAsync(`INSERT OR IGNORE INTO sync_conflicts
      (id,scope,mutation_id,local_write,server_payload,server_version,server_deleted,created_at) VALUES (?,?,?,?,?,?,?,?)`,
    this.newId(), scope, local.id, JSON.stringify(local), JSON.stringify(serverPayload), serverVersion,
    Number(serverDeleted), this.now());
  }

  conflicts(scope: string): Promise<SyncConflict[]> {
    return this.mutex.run(async () => (await this.db.getAllAsync<ConflictRecord>(
      'SELECT * FROM sync_conflicts WHERE scope=? ORDER BY created_at DESC,id', scope)).map((row) => ({
      id: row.id, local: JSON.parse(row.local_write) as PendingWrite,
      serverPayload: JSON.parse(row.server_payload) as JsonObject, serverVersion: row.server_version,
      serverDeleted: !!row.server_deleted, createdAt: row.created_at,
    })));
  }

  discardConflict(scope: string, id: string): Promise<void> {
    return this.mutex.run(async () => { await this.db.runAsync('DELETE FROM sync_conflicts WHERE scope=? AND id=?', scope, id); });
  }

  /** Explicit recovery creates a new record. It never overwrites/resurrects the authoritative original. */
  restoreConflictAsCopy(scope: string, id: string, reviewedPayload?: JsonObject): Promise<PendingWrite> {
    return this.mutex.run(async () => {
      let restored!: PendingWrite;
      await this.db.withExclusiveTransactionAsync(async (tx) => {
      const conflict = await tx.getFirstAsync<ConflictRecord>('SELECT * FROM sync_conflicts WHERE scope=? AND id=?', scope, id);
      if (!conflict) throw new Error('Conflict no longer available for this account');
      const local = JSON.parse(conflict.local_write) as PendingWrite;
      if (local.op === 'delete') throw new Error('This conflict records a deletion; review the current item before deleting');
      checkedTable(local.table);
      const rowId = this.newId();
      restored = { ...local, id: this.newId(), rowId, baseVersion: 0,
        updatedAt: this.now(), payload: { ...(reviewedPayload ?? local.payload), id: rowId } };
      await tx.runAsync(`INSERT INTO sync_outbox
        (mutation_id,scope,table_name,row_id,op,base_version,updated_at,payload) VALUES (?,?,?,?,?,?,?,?)`,
      restored.id, scope, restored.table, rowId, 'upsert', 0, restored.updatedAt, JSON.stringify(restored.payload));
      await this.saveRow(tx, scope, { table: restored.table, rowId, version: 0, payload: restored.payload,
        updatedAt: restored.updatedAt, deleted: false, mutationId: restored.id });
      await tx.runAsync('DELETE FROM sync_conflicts WHERE scope=? AND id=?', scope, id);
      });
      return restored;
    });
  }

  close(): Promise<void> { return this.mutex.run(() => this.db.closeAsync()); }
}

export async function openOfflineStore(newId: () => string): Promise<SQLiteStore> {
  const { openDatabaseAsync } = await import('expo-sqlite');
  const db = await openDatabaseAsync('steer-offline-v1.db');
  const store = new SQLiteStore(db, newId);
  await store.initialize();
  return store;
}
