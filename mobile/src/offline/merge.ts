import type { JsonObject, SyncChange, SyncOp, SyncTable } from '../api/types';

export interface LocalRow {
  table: SyncTable;
  rowId: string;
  payload: JsonObject;
  version: number;
  updatedAt: string;
  deleted: boolean;
  mutationId: string | null;
}

export interface PendingWrite {
  id: string;
  table: SyncTable;
  rowId: string;
  op: SyncOp;
  baseVersion: number;
  updatedAt: string;
  payload: JsonObject;
}

function utcMillis(value: string | null): number {
  if (!value) return Number.NaN;
  // SQLite-backed API records can omit the offset even though server timestamps are UTC.
  const qualified = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : value + 'Z';
  return Date.parse(qualified);
}

/** The server's per-row version is authoritative; time resolves competing pending local edits. */
export function mergeIncoming(local: LocalRow | null, remote: SyncChange): LocalRow {
  if (local && remote.version < local.version) return local;
  const remoteTime = utcMillis(remote.updated_at);
  const localTime = local ? utcMillis(local.updatedAt) : Number.NaN;
  if (local?.mutationId && (!Number.isFinite(remoteTime) || localTime >= remoteTime)) {
    // Preserve the queued edit until push receives a server decision. Retain the latest known server version.
    return { ...local, version: Math.max(local.version, remote.version) };
  }
  return {
    table: remote.table, rowId: remote.row_id, version: remote.version,
    updatedAt: remote.updated_at ?? local?.updatedAt ?? new Date(0).toISOString(),
    payload: remote.payload, deleted: remote.op === 'delete', mutationId: null,
  };
}
