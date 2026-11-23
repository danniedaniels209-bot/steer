import { Mutex } from '../lib/mutex';
import type { SqlDatabase } from '../offline/store';
import { b64, bytes, unbase, type Content, type Delivery } from './crypto';
import type { NearbyEvent, NearbyService } from './service';
import type { NearbyStore } from './store';
import type { ShareFiles } from './share-files';

export const SHARE_KINDS = ['document', 'file', 'image', 'deck', 'quiz', 'lesson_plan', 'notes', 'memory', 'contact', 'task',
  'list', 'space_item', 'product_list', 'price_list', 'catalogue', 'invoice', 'quotation', 'voice_note', 'snapshot'] as const;
export interface ShareFile { id: string; name: string; mime: string; size: number; sha256: string; chunk_size: 2048 | 49152 }
export interface ShareItem { kind: typeof SHARE_KINDS[number]; title: string; data: Record<string, unknown>; files: string[] }
export interface ShareManifest { v: 1; title: string; items: ShareItem[]; files: ShareFile[] }
interface Transfer { id: string; peer: string; outgoing: boolean; accepted: boolean; manifest: ShareManifest; uris: Record<string, string>; complete: boolean; synced: boolean }
type TransferRow = { id: string; peer: string; outgoing: number; accepted?: number; manifest: string; uris: string; complete: number; synced: number };
const decode = (row: TransferRow): Transfer => ({ ...row, outgoing: Boolean(row.outgoing), accepted: row.accepted === undefined ? true : Boolean(row.accepted), complete: Boolean(row.complete),
  synced: Boolean(row.synced), manifest: JSON.parse(row.manifest) as ShareManifest, uris: JSON.parse(row.uris) as Record<string, string> });
export interface ShareImportState { id: string; status: string; missing: Record<string, number[]>; documents: Record<string, string> }
export interface ShareServer {
  begin(delivery: Required<Delivery>): Promise<ShareImportState>;
  chunk(transfer: string, file: string, index: number, data: string): Promise<unknown>;
  finish(transfer: string): Promise<ShareImportState>;
}

export function validateManifest(value: unknown): ShareManifest {
  const manifest = value as ShareManifest | undefined;
  if (!manifest || manifest.v !== 1 || typeof manifest.title !== 'string' || !manifest.title.trim() || manifest.title.length > 200
    || !Array.isArray(manifest.items) || !manifest.items.length || manifest.items.length > 100
    || !Array.isArray(manifest.files) || manifest.files.length > 16) throw new Error('Invalid share manifest');
  const ids = new Set<string>(); let size = 0;
  for (const file of manifest.files) {
    if (!/^[a-f0-9]{32}$/.test(file.id) || ids.has(file.id) || !/^[^\x00-\x1f/\\]{1,160}$/.test(file.name)
      || !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(file.mime) || file.mime.length > 120 || !Number.isInteger(file.size)
      || file.size < 0 || file.size > 25 * 1024 * 1024 || !/^[a-f0-9]{64}$/.test(file.sha256) || ![2048, 49152].includes(file.chunk_size)) throw new Error('Invalid shared file');
    ids.add(file.id); size += file.size;
  }
  if (size > 100 * 1024 * 1024) throw new Error('Share exceeds100MiB');
  for (const item of manifest.items) {
    if (!SHARE_KINDS.includes(item.kind) || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 200
      || !item.data || typeof item.data !== 'object' || Array.isArray(item.data) || !Array.isArray(item.files)
      || item.files.length > 16 || item.files.some((id) => !ids.has(id))) throw new Error('Invalid shared item');
  }
  if (bytes(JSON.stringify(manifest)).length > 60_000) throw new Error('Share metadata is too large');
  return manifest;
}

/** Durable manifest + sparse file chunks. Out-of-range/Internet failures retain staged data for resume. */
export class NearbyShares {
  private mutex = new Mutex();
  private stopContent: () => void;
  private requested = new Map<string, Set<number>>();
  private retry: ReturnType<typeof setTimeout> | null = null;
  private paused = true;
  constructor(private db: SqlDatabase, private scope: string, private service: NearbyService,
    private journal: NearbyStore, private files: ShareFiles, private newId: () => string, private active = () => true) {
    this.stopContent = service.onContent((event) => {
      if (['share', 'share_chunk', 'share_need', 'share_done'].includes(event.content.kind)) {
        void this.mutex.run(() => this.receive(event)).catch(() => { /* Durable missing ranges remain available for explicit resume. */ });
      }
    });
  }
  async initialize(): Promise<void> {
    this.assertActive();
    await this.db.execAsync(`CREATE TABLE IF NOT EXISTS nearby_transfers(scope TEXT NOT NULL,id TEXT NOT NULL,
      peer TEXT NOT NULL,outgoing INTEGER NOT NULL,accepted INTEGER NOT NULL DEFAULT 1,manifest TEXT NOT NULL,uris TEXT NOT NULL,complete INTEGER NOT NULL DEFAULT 0,
      synced INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(scope,id));
      CREATE TABLE IF NOT EXISTS nearby_file_parts(scope TEXT NOT NULL,transfer_id TEXT NOT NULL,file_id TEXT NOT NULL,
      part_index INTEGER NOT NULL,PRIMARY KEY(scope,transfer_id,file_id,part_index));
      CREATE TABLE IF NOT EXISTS nearby_removed_shares(scope TEXT NOT NULL,id TEXT NOT NULL,PRIMARY KEY(scope,id));`);
    try { await this.db.execAsync('ALTER TABLE nearby_transfers ADD COLUMN accepted INTEGER NOT NULL DEFAULT 1'); } catch { /* already present */ }
    // Recover a received manifest even if the process stopped after journal commit but before the file worker ran.
    for (const row of await this.journal.pending()) if (!row.outgoing && row.kind === 'share' && !await this.get(row.id)) {
      await this.incoming(JSON.parse(row.body) as Content, Boolean(row.receipt)).catch(() => {});
    }
    // Only resume transfers the receiver already explicitly accepted.
    for (const row of await this.list()) if (!row.outgoing && row.accepted && !row.complete) await this.request(row).catch(() => {});
  }
  private async get(id: string): Promise<Transfer | null> {
    const row = await this.db.getFirstAsync<TransferRow>('SELECT * FROM nearby_transfers WHERE scope=? AND id=?', this.scope, id);
    return row ? decode(row) : null;
  }
  async list(): Promise<Transfer[]> {
    this.assertActive();
    return (await this.db.getAllAsync<TransferRow>('SELECT * FROM nearby_transfers WHERE scope=? ORDER BY synced,complete,rowid DESC LIMIT 500', this.scope)).map(decode);
  }
  private async save(value: Transfer): Promise<void> {
    await this.db.runAsync(`INSERT INTO nearby_transfers(scope,id,peer,outgoing,accepted,manifest,uris,complete,synced) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(scope,id) DO UPDATE SET accepted=excluded.accepted,uris=excluded.uris,complete=excluded.complete,synced=excluded.synced`,
    this.scope, value.id, value.peer, Number(value.outgoing), Number(value.accepted), JSON.stringify(value.manifest), JSON.stringify(value.uris), Number(value.complete), Number(value.synced));
  }
  private async capacity(extra: number): Promise<void> {
    const rows = (await this.db.getAllAsync<TransferRow>('SELECT * FROM nearby_transfers WHERE scope=? LIMIT 501', this.scope)).map(decode);
    if (rows.length >= 500 || rows.filter((row) => !row.complete).length >= 10
      || rows.reduce((total, row) => total + row.manifest.files.reduce((n, file) => n + file.size, 0), extra) > 256 * 1024 * 1024) throw new Error('Nearby file inbox is full; remove older local copies');
  }
  async send(peer: string, title: string,
    selected: { kind: ShareItem['kind']; title: string; data: Record<string, unknown>; fileIndexes?: number[] }[],
    selectedFiles: { uri: string; name: string; mime: string }[] = []): Promise<string> {
    return this.mutex.run(() => this.sendSelection(peer, title, selected, selectedFiles));
  }
  private async sendSelection(peer: string, title: string,
    selected: { kind: ShareItem['kind']; title: string; data: Record<string, unknown>; fileIndexes?: number[] }[],
    selectedFiles: { uri: string; name: string; mime: string }[]): Promise<string> {
    this.assertActive();
    if (selectedFiles.length > 16) throw new Error('Select up to16 files');
    const sizes = await Promise.all(selectedFiles.map((file) => this.files.size(file.uri)));
    const total = sizes.reduce((a, b) => a + b, 0);
    if (total > 100 * 1024 * 1024) throw new Error('Share exceeds100MiB');
    await this.capacity(total);
    const id = this.newId(), uris: Record<string, string> = {};
    const files: ShareFile[] = selectedFiles.map((file, index) => ({ id: this.newId(), name: file.name, mime: file.mime,
      size: sizes[index]!, sha256: '0'.repeat(64), chunk_size: total <= 16 * 1024 ? 2048 : 49152 }));
    const manifest = validateManifest({ v: 1, title, files, items: selected.map((item) => ({ kind: item.kind, title: item.title,
      data: item.data, files: (item.fileIndexes ?? []).map((index) => files[index]?.id ?? '') })) });
    let size = 0;
    try {
      for (let index = 0; index < selectedFiles.length; index++) {
        const file = files[index]!;
        const staged = await this.files.stage(selectedFiles[index]!.uri, file.id); size += staged.size;
        uris[file.id] = staged.uri; file.size = staged.size; file.sha256 = staged.sha256;
      }
      validateManifest(manifest);
    } catch (error) {
      await Promise.allSettled(Object.values(uris).map((uri) => this.files.remove(uri)));
      throw error;
    }
    if (size <= 16 * 1024) files.forEach((file) => { file.chunk_size = 2048; });
    await this.save({ id, peer, outgoing: true, accepted: true, manifest, uris, complete: false, synced: false });
    await this.service.send(peer, 'share', { manifest }, id);
    return id;
  }
  private async incoming(content: Content, alreadyAccepted = false): Promise<Transfer> {
    if (await this.db.getFirstAsync('SELECT id FROM nearby_removed_shares WHERE scope=? AND id=?', this.scope, content.id)) throw new Error('Share was removed by this receiver');
    const prior = await this.get(content.id);
    if (prior) return prior;
    const manifest = validateManifest(content.payload.manifest);
    const uris: Record<string, string> = {};
    if (alreadyAccepted) {
      await this.capacity(manifest.files.reduce((n, file) => n + file.size, 0));
      for (const file of manifest.files) uris[file.id] = await this.files.allocate(content.id, file.id);
    }
    const row: Transfer = { id: content.id, peer: content.from_device, outgoing: false, accepted: alreadyAccepted, manifest, uris, complete: false, synced: false };
    await this.save(row); return row;
  }
  /** Receiver explicitly taps Accept: signs the receipt, allocates storage, and starts downloading chunks. */
  async accept(id: string): Promise<void> {
    this.assertActive();
    await this.mutex.run(async () => {
      const row = await this.get(id);
      if (!row || row.outgoing) throw new Error('Incoming nearby share not found');
      if (row.accepted) {
        if (!row.complete) await this.request(row);
        return;
      }
      await this.capacity(row.manifest.files.reduce((n, file) => n + file.size, 0));
      await this.service.acceptDelivery(id);
      const uris: Record<string, string> = {};
      for (const file of row.manifest.files) uris[file.id] = await this.files.allocate(row.id, file.id);
      row.accepted = true;
      row.uris = uris;
      await this.save(row);
      await this.request(row);
    });
  }
  /** Receiver explicitly declines an incoming share offer without signing a receipt or downloading files. */
  async decline(id: string): Promise<void> {
    await this.remove(id);
  }
  async pendingOffers(): Promise<Transfer[]> {
    return (await this.list()).filter((row) => !row.outgoing && !row.accepted);
  }
  private async missing(row: Transfer, file: ShareFile): Promise<number[]> {
    const parts = await this.db.getAllAsync<{ part_index: number }>('SELECT part_index FROM nearby_file_parts WHERE scope=? AND transfer_id=? AND file_id=?', this.scope, row.id, file.id);
    const have = new Set(parts.map((part) => part.part_index));
    return Array.from({ length: Math.ceil(file.size / file.chunk_size) }, (_, index) => index).filter((index) => !have.has(index));
  }
  private canSend(row: Transfer): boolean {
    const medium = this.service.medium(row.peer);
    return medium === 'wifi' || (medium === 'ble' && row.manifest.files.reduce((n, file) => n + file.size, 0) <= 16 * 1024);
  }
  private async request(row: Transfer): Promise<void> {
    const connected = this.canSend(row);
    let remaining = false;
    for (const file of row.manifest.files) {
      const missing = await this.missing(row, file);
      if (missing.length) {
        remaining = true;
        const key = `${row.id}:${file.id}`;
        if (connected && !this.requested.get(key)?.size) {
          const indexes = missing.slice(0, 16); this.requested.set(key, new Set(indexes));
          await this.service.send(row.peer, 'share_need', { transfer: row.id, file: file.id, indexes });
        }
      }
    }
    if (!remaining) {
      for (const file of row.manifest.files) if (await this.files.digest(row.uris[file.id]!) !== file.sha256) throw new Error('Nearby file checksum failed');
      row.complete = true; await this.save(row);
      if (this.canSend(row)) await this.service.send(row.peer, 'share_done', { transfer: row.id });
    }
  }
  private async receive(event: NearbyEvent): Promise<void> {
    this.assertActive();
    const content = event.content, data = content.payload;
    if (content.kind === 'share') {
      const row = await this.incoming(content, false);
      if (!row.accepted) return; // Wait for explicit user Accept before downloading or acknowledging.
      if (row.complete) { if (this.canSend(row)) await this.service.send(row.peer, 'share_done', { transfer: row.id }); }
      else await this.request(row);
      return;
    }
    if (typeof data.transfer !== 'string') return;
    const row = await this.get(data.transfer);
    if (!row || row.peer !== content.from_device
      || (event.medium === 'ble' && row.manifest.files.reduce((n, file) => n + file.size, 0) > 16 * 1024)) return;
    if (!row.outgoing && !row.accepted) return; // Ignore unsolicited chunks before the receiver taps Accept.
    if (row.complete && !row.outgoing) return;
    if (content.kind === 'share_done' && row.outgoing) {
      row.complete = true; row.synced = true; await this.save(row); await this.journal.synced(row.id, 'local:sent-share'); return;
    }
    const file = row.manifest.files.find((file) => file.id === data.file);
    if (!file) return;
    if (content.kind === 'share_need' && row.outgoing && Array.isArray(data.indexes) && data.indexes.length <= 16) {
      for (const index of new Set(data.indexes)) {
        if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= Math.ceil(file.size / file.chunk_size)) throw new Error('Invalid requested chunk');
        const bytes = await this.files.read(row.uris[file.id]!, index * file.chunk_size, Math.min(file.chunk_size, file.size - index * file.chunk_size));
        await this.service.send(row.peer, 'share_chunk', { transfer: row.id, file: file.id, index, data: b64(bytes) });
      }
    } else if (content.kind === 'share_chunk' && !row.outgoing && Number.isInteger(data.index) && typeof data.data === 'string') {
      const index = data.index as number;
      if (index < 0 || index >= Math.ceil(file.size / file.chunk_size) || data.data.length > 65536) throw new Error('Invalid received chunk');
      const bytes = unbase(data.data, Math.min(file.chunk_size, file.size - index * file.chunk_size));
      const exists = await this.db.getFirstAsync('SELECT part_index FROM nearby_file_parts WHERE scope=? AND transfer_id=? AND file_id=? AND part_index=?', this.scope, row.id, file.id, index);
      if (!exists) {
        await this.files.write(row.uris[file.id]!, index * file.chunk_size, bytes);
        await this.db.runAsync('INSERT OR IGNORE INTO nearby_file_parts(scope,transfer_id,file_id,part_index) VALUES (?,?,?,?)', this.scope, row.id, file.id, index);
      }
      this.requested.get(`${row.id}:${file.id}`)?.delete(index);
      await this.request(row);
    }
  }
  async resume(): Promise<void> {
    this.assertActive();
    this.paused = false; this.requested.clear();
    await this.mutex.run(async () => {
      for (const row of await this.list()) {
        if (!this.canSend(row)) continue;
        try { // a failing transfer (e.g. checksum) must not stall the others or stop the 10 s retry
          if (!row.outgoing && row.accepted && !row.complete) await this.request(row);
          else if (!row.outgoing && row.accepted && row.complete) await this.service.send(row.peer, 'share_done', { transfer: row.id });
          else if (row.outgoing && !row.complete) {
            if (!await this.journal.get(row.id)) await this.service.send(row.peer, 'share', { manifest: row.manifest }, row.id);
            else await this.service.flush(row.peer);
          }
        } catch { /* durable state remains for the next resume */ }
      }
    });
    if (!this.paused) { if (this.retry) clearTimeout(this.retry); this.retry = setTimeout(() => { void this.resume().catch(() => {}); }, 10_000); }
  }
  pause(): void { this.paused = true; if (this.retry) clearTimeout(this.retry); this.retry = null; }
  async synchronize(server: ShareServer): Promise<void> {
    this.assertActive();
    for (const row of await this.list()) {
      if (row.outgoing || !row.accepted || !row.complete || row.synced) continue;
      if (!await this.service.isPaired(row.peer)) continue;
      const delivery = await this.journal.get(row.id);
      if (!delivery?.receipt) throw new Error('Missing share recipient proof');
      const remote = await server.begin({ body: delivery.body, signature: delivery.signature, receipt: delivery.receipt });
      if (remote.status !== 'ready') for (const file of row.manifest.files) for (const index of remote.missing[file.id] ?? []) {
        const data = await this.files.read(row.uris[file.id]!, index * file.chunk_size, Math.min(file.chunk_size, file.size - index * file.chunk_size));
        await server.chunk(row.id, file.id, index, b64(data));
      }
      await server.finish(row.id);
      row.synced = true; await this.save(row); await this.journal.synced(row.id, row.id);
    }
  }
  async copies() {
    return (await this.list()).filter((row) => !row.outgoing && row.accepted && row.complete).map((row) => ({ id: row.id,
      owner_scope: this.scope, manifest: row.manifest, files: row.uris }));
  }
  async remove(id: string): Promise<void> {
    this.assertActive();
    const row = await this.get(id); if (!row) return;
    await this.mutex.run(async () => {
      for (const uri of Object.values(row.uris)) await this.files.remove(uri);
      await this.db.runAsync('INSERT OR IGNORE INTO nearby_removed_shares(scope,id) VALUES (?,?)', this.scope, id);
      await this.db.runAsync('DELETE FROM nearby_file_parts WHERE scope=? AND transfer_id=?', this.scope, id);
      await this.db.runAsync('DELETE FROM nearby_transfers WHERE scope=? AND id=?', this.scope, id);
      await this.journal.forget(id);
    });
  }
  dispose(): void { this.pause(); this.stopContent(); this.requested.clear(); }
  private assertActive(): void { if (!this.active()) throw new Error('Activate this installation before sharing'); }
}
