import { SessionChanged, type ApiClient } from '../api/client';
import type { SyncPull, SyncPush, SyncWrite } from '../api/types';
import type { OfflineStore } from './store';

export interface SyncTransport {
  readonly scope: string | null;
  readonly featuresActive?: boolean;
  pull(since: number, expectedScope: string): Promise<SyncPull>;
  push(clientId: string, changes: SyncWrite[], expectedScope: string): Promise<SyncPush>;
}

export class SyncEngine {
  private running: Promise<void> | null = null;

  constructor(private readonly scope: string, private readonly store: OfflineStore,
    private readonly api: SyncTransport | ApiClient) {}

  run(): Promise<void> {
    if (!this.running) this.running = this.synchronize().finally(() => { this.running = null; });
    return this.running;
  }

  private assertScope(): void {
    if (this.api.scope !== this.scope) throw new SessionChanged();
    if (this.api.featuresActive === false) throw new Error('Activate this installation before syncing');
  }

  private async synchronize(): Promise<void> {
    this.assertScope();
    const clientId = await this.store.clientId();
    // Drain bounded batches. A fresh mutation ID prevents an old response from deleting a newer edit.
    for (let batch = 0; batch < 100; batch += 1) {
      this.assertScope();
      const pending = await this.store.pending(this.scope);
      if (!pending.length) break;
      const response = await this.api.push(clientId, pending.map((change) => ({
        table: change.table, row_id: change.rowId, op: change.op, base_version: change.baseVersion,
        updated_at: change.updatedAt, payload: change.payload,
      })), this.scope);
      this.assertScope();
      if (response.results.length !== pending.length) throw new Error('Incomplete sync acknowledgement; queued writes retained');
      for (let index = 0; index < pending.length; index += 1) {
        const sent = pending[index];
        const result = response.results[index];
        if (!sent || !result || sent.table !== result.table || sent.rowId !== result.row_id
          || !['applied', 'conflict_server_wins'].includes(result.status)) throw new Error('Invalid sync acknowledgement');
        await this.store.settle(this.scope, sent, result);
      }
    }
    // Drain every page; only the committed page.next_since becomes the next cursor.
    let since = await this.store.cursor(this.scope);
    for (let pageCount = 0; pageCount < 1000; pageCount += 1) {
      this.assertScope();
      const page = await this.api.pull(since, this.scope);
      this.assertScope();
      if (page.next_since < since || (page.has_more && page.next_since <= since)) throw new Error('Sync cursor did not advance');
      let previousSeq = since;
      for (const change of page.changes) {
        if (!Number.isSafeInteger(change.seq) || change.seq <= previousSeq || change.seq > page.next_since) {
          throw new Error('Invalid sync change sequence');
        }
        previousSeq = change.seq;
      }
      if (!Number.isSafeInteger(page.next_since)) throw new Error('Invalid sync cursor');
      await this.store.applyPull(this.scope, page);
      since = page.next_since;
      if (!page.has_more) return;
    }
    throw new Error('Sync page limit reached; resume on the next refresh');
  }
}
