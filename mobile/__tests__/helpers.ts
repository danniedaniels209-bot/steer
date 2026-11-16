import { DatabaseSync } from 'node:sqlite';
import type { Session } from '../src/api/types';
import type { SessionVault } from '../src/auth/vault';
import type { SqlConnection, SqlDatabase } from '../src/offline/store';

export const session: Session = {
  serverUrl: 'https://steer.example', access_token: 'access-old-private', refresh_token: 'refresh-old-private',
  token_type: 'bearer', expires_in: 900,
  user: { id: 'owner', email: 'owner@example.com', display_name: 'Owner', locale: 'en', timezone: 'Africa/Lagos', created_at: '2026-01-01T00:00:00Z' },
};

export const rotated = { access_token: 'access-new-private', refresh_token: 'refresh-new-private', token_type: 'bearer' as const, expires_in: 900 };

export class MemoryVault implements SessionVault {
  constructor(public value: Session | null = session) {}
  async read(): Promise<Session | null> { return this.value; }
  async write(next: Session | null): Promise<void> { this.value = next; }
}

export function response(status: number, data: unknown = {}): Response {
  return { status, ok: status >= 200 && status < 300, json: async () => data } as Response;
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

export async function eventually(predicate: () => boolean): Promise<void> {
  for (let tries = 0; tries < 100; tries += 1) {
    if (predicate()) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  throw new Error('Expected asynchronous condition did not occur');
}

/** Real SQLite, not a map that mirrors the implementation. No emulator or provider network needed. */
export class NodeSqlite implements SqlDatabase {
  private db: DatabaseSync;
  constructor(filename = ':memory:') { this.db = new DatabaseSync(filename); }
  async execAsync(sql: string): Promise<void> { this.db.exec(sql); }
  async runAsync(sql: string, ...params: (string | number | null)[]) {
    const result = this.db.prepare(sql).run(...params);
    return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
  }
  async getFirstAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T | null> {
    return this.db.prepare(sql).get(...params) as T | undefined ?? null;
  }
  async getAllAsync<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[];
  }
  async withExclusiveTransactionAsync(work: (transaction: SqlConnection) => Promise<void>): Promise<void> {
    this.db.exec('BEGIN IMMEDIATE');
    try { await work(this); this.db.exec('COMMIT'); }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  async closeAsync(): Promise<void> { this.db.close(); }
}
