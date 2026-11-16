import { Mutex } from '../lib/mutex';
import type { SqlDatabase } from '../offline/store';
import type { Certificate, Content, Delivery } from './crypto';
import { bytes, hash } from './crypto';
import { NearbyShares } from './shares';
import type { NearbyService } from './service';
import type { ShareFiles } from './share-files';

export interface StoredDelivery extends Delivery { id: string; peer_device: string; outgoing: boolean; kind: Content['kind']; synced: boolean }
type Row = { id: string; peer_device: string; outgoing: number; kind: Content['kind']; body: string; signature: string; receipt: string | null; synced: number };
const decode = (row: Row): StoredDelivery => ({ ...row, outgoing: Boolean(row.outgoing), synced: Boolean(row.synced), receipt: row.receipt ?? undefined });

/** Uses the same SQLite connection abstraction as the offline store, with separate People journal tables. */
export class NearbyStore {
  private mutex = new Mutex();
  constructor(private db: SqlDatabase, readonly scope: string) {}
  shares(service: NearbyService, files: ShareFiles, newId: () => string, active = () => true): NearbyShares {
    return new NearbyShares(this.db, this.scope, service, this, files, newId, active);
  }
  async peers(): Promise<Certificate[]> {
    return (await this.db.getAllAsync<{ certificate: string }>('SELECT certificate FROM nearby_peers WHERE scope=?', this.scope)).map((row) => JSON.parse(row.certificate) as Certificate);
  }
  async initialize(): Promise<void> {
    await this.db.execAsync(`CREATE TABLE IF NOT EXISTS nearby_peers (
      scope TEXT NOT NULL,device_id TEXT NOT NULL,user_id TEXT NOT NULL,certificate TEXT NOT NULL,PRIMARY KEY(scope,device_id));
      CREATE TABLE IF NOT EXISTS nearby_blocks(scope TEXT NOT NULL,user_id TEXT NOT NULL,local_only INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(scope,user_id));
      CREATE TABLE IF NOT EXISTS nearby_journal(scope TEXT NOT NULL,id TEXT NOT NULL,peer_device TEXT NOT NULL,
      outgoing INTEGER NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL,body_hash TEXT NOT NULL,signature TEXT NOT NULL,
      receipt TEXT,synced INTEGER NOT NULL DEFAULT 0,server_ref TEXT,PRIMARY KEY(scope,id));
      CREATE TABLE IF NOT EXISTS nearby_server_history(scope TEXT NOT NULL,id TEXT NOT NULL,conversation_id TEXT NOT NULL,
      payload TEXT NOT NULL,PRIMARY KEY(scope,id));`);
  }
  async pair(device: string, user: string, certificate: Certificate): Promise<void> {
    await this.mutex.run(async () => {
      const prior = await this.peer(device);
      const count = await this.db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM nearby_peers WHERE scope=?', this.scope);
      if (!prior && (count?.n ?? 0) >= 512) throw new Error('Unpair an old nearby device first');
      if (prior && hash(prior.body) !== hash(certificate.body)) {
        const old = JSON.parse(prior.body) as { sign_key: string; box_key: string; user_id: string };
        const next = JSON.parse(certificate.body) as typeof old;
        if (old.sign_key !== next.sign_key || old.box_key !== next.box_key || old.user_id !== next.user_id) throw new Error('Unpair before changing peer keys');
      }
      await this.db.runAsync('INSERT OR REPLACE INTO nearby_peers(scope,device_id,user_id,certificate) VALUES (?,?,?,?)', this.scope, device, user, JSON.stringify(certificate));
    });
  }
  async peer(device: string): Promise<Certificate | null> {
    const row = await this.db.getFirstAsync<{ certificate: string }>('SELECT certificate FROM nearby_peers WHERE scope=? AND device_id=?', this.scope, device);
    return row ? JSON.parse(row.certificate) as Certificate : null;
  }
  async blocked(user: string): Promise<boolean> {
    return Boolean(await this.db.getFirstAsync('SELECT user_id FROM nearby_blocks WHERE scope=? AND user_id=?', this.scope, user));
  }
  async block(user: string): Promise<void> {
    await this.db.runAsync('INSERT INTO nearby_blocks(scope,user_id,local_only) VALUES (?,?,1) ON CONFLICT(scope,user_id) DO UPDATE SET local_only=1', this.scope, user);
  }
  async pendingBlocks(): Promise<string[]> {
    return (await this.db.getAllAsync<{ user_id: string }>('SELECT user_id FROM nearby_blocks WHERE scope=? AND local_only=1', this.scope)).map((row) => row.user_id);
  }
  async blockSynced(user: string): Promise<void> {
    await this.db.runAsync('UPDATE nearby_blocks SET local_only=0 WHERE scope=? AND user_id=?', this.scope, user);
  }
  async replaceBlocks(users: string[]): Promise<void> {
    await this.mutex.run(() => this.db.withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync('DELETE FROM nearby_blocks WHERE scope=? AND local_only=0', this.scope);
      for (const user of new Set(users)) await tx.runAsync('INSERT OR IGNORE INTO nearby_blocks(scope,user_id) VALUES (?,?)', this.scope, user);
    }));
  }
  async unpair(device: string): Promise<void> {
    await this.db.runAsync('DELETE FROM nearby_peers WHERE scope=? AND device_id=?', this.scope, device);
  }
  async put(delivery: Delivery, peer: string, outgoing: boolean): Promise<boolean> {
    const content = JSON.parse(delivery.body) as Content;
    let added = false;
    await this.mutex.run(() => this.db.withExclusiveTransactionAsync(async (tx) => {
      const prior = await tx.getFirstAsync<{ body_hash: string }>('SELECT body_hash FROM nearby_journal WHERE scope=? AND id=?', this.scope, content.id);
      if (prior) { if (prior.body_hash !== hash(delivery.body)) throw new Error('Conflicting nearby message ID'); return; }
      const count = await tx.getFirstAsync<{ n: number; size: number }>('SELECT COUNT(*) AS n,COALESCE(SUM(LENGTH(CAST(body AS BLOB))),0) AS size FROM nearby_journal WHERE scope=? AND synced=0', this.scope);
      if ((count?.n ?? 0) >= 5000) throw new Error('Nearby journal is full; sync or remove old records');
      if ((count?.size ?? 0) + bytes(delivery.body).length > 32 * 1024 * 1024) throw new Error('Nearby pending storage exceeds 32 MiB');
      await tx.runAsync('INSERT INTO nearby_journal(scope,id,peer_device,outgoing,kind,body,body_hash,signature,receipt) VALUES (?,?,?,?,?,?,?,?,?)',
        this.scope, content.id, peer, Number(outgoing), content.kind, delivery.body, hash(delivery.body), delivery.signature, delivery.receipt ?? null);
      added = true;
    }));
    return added;
  }
  async get(id: string): Promise<StoredDelivery | null> {
    const row = await this.db.getFirstAsync<Row>('SELECT * FROM nearby_journal WHERE scope=? AND id=?', this.scope, id);
    return row ? decode(row) : null;
  }
  async list(): Promise<StoredDelivery[]> {
    return (await this.db.getAllAsync<Row>('SELECT * FROM nearby_journal WHERE scope=? ORDER BY rowid DESC LIMIT 5000', this.scope)).reverse().map(decode);
  }
  async pending(): Promise<StoredDelivery[]> {
    return (await this.db.getAllAsync<Row>('SELECT * FROM nearby_journal WHERE scope=? AND (synced=0 OR receipt IS NULL) ORDER BY rowid LIMIT 5000', this.scope)).map(decode);
  }
  async receipt(id: string, receipt: string): Promise<void> {
    await this.db.runAsync('UPDATE nearby_journal SET receipt=? WHERE scope=? AND id=?', receipt, this.scope, id);
  }
  async synced(id: string, serverRef: string): Promise<void> {
    await this.db.runAsync('UPDATE nearby_journal SET synced=1,server_ref=? WHERE scope=? AND id=?', serverRef, this.scope, id);
  }
  async forget(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM nearby_journal WHERE scope=? AND id=?', this.scope, id);
  }
  async cacheHistory(conversation: string, messages: Record<string, unknown>[]): Promise<void> {
    await this.mutex.run(() => this.db.withExclusiveTransactionAsync(async (tx) => {
      for (const message of messages) {
        if (typeof message.id !== 'string' || message.conversation_id !== conversation) throw new Error('Invalid server conversation message');
        await tx.runAsync('INSERT INTO nearby_server_history(scope,id,conversation_id,payload) VALUES (?,?,?,?) ON CONFLICT(scope,id) DO UPDATE SET payload=excluded.payload',
          this.scope, message.id, conversation, JSON.stringify(message));
      }
    }));
  }
  async history(ownUser: string, peerUser: string, conversation?: string): Promise<Record<string, unknown>[]> {
    if (await this.blocked(peerUser)) return [];
    const messages = new Map<string, Record<string, unknown>>();
    for (const row of await this.list()) if (row.kind === 'text') {
      const content = JSON.parse(row.body) as Content;
      if ((content.from_user === ownUser && content.to_user === peerUser) || (content.from_user === peerUser && content.to_user === ownUser)) {
        messages.set(row.id, { id: row.id, user_id: content.from_user, text: content.payload.text,
          created_at: content.created_at, nearby: true, delivered: Boolean(row.receipt) });
      }
    }
    if (conversation) for (const row of await this.db.getAllAsync<{ id: string; payload: string }>(
      'SELECT id,payload FROM nearby_server_history WHERE scope=? AND conversation_id=?', this.scope, conversation)) {
      messages.set(row.id, JSON.parse(row.payload) as Record<string, unknown>);
    }
    return [...messages.values()].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id)));
  }
}
