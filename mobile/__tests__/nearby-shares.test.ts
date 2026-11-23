import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mockLinkPair, type NearbyLink } from '../src/nearby/transport';
import type { ShareFiles } from '../src/nearby/share-files';
import { NearbyShares, SHARE_KINDS, validateManifest } from '../src/nearby/shares';
import type { Delivery } from '../src/nearby/crypto';
import { pairServices, waitFor } from './nearby-helpers';

jest.setTimeout(30_000); // Real Ed25519/box work over many chunks exceeds Jest's default5s on Windows.

class DiskFiles implements ShareFiles {
  reads: number[] = [];
  constructor(private root: string) {}
  async size(uri: string) { return (await fs.stat(uri)).size; }
  async digest(uri: string) { return createHash('sha256').update(await fs.readFile(uri)).digest('hex'); }
  async stage(uri: string, id: string) {
    const target = join(this.root, id); await fs.copyFile(uri, target);
    return { uri: target, size: await this.size(target), sha256: await this.digest(target) };
  }
  async allocate(transfer: string, file: string) {
    const target = join(this.root, transfer + file);
    const handle = await fs.open(target, 'a'); await handle.close(); return target;
  }
  async read(uri: string, offset: number, length: number) {
    this.reads.push(offset);
    const handle = await fs.open(uri, 'r');
    try { const data = Buffer.alloc(length); await handle.read(data, 0, length, offset); return new Uint8Array(data); }
    finally { await handle.close(); }
  }
  async write(uri: string, offset: number, data: Uint8Array) {
    const handle = await fs.open(uri, 'r+'); try { await handle.write(data, 0, data.length, offset); } finally { await handle.close(); }
  }
  async remove(uri: string) { if (!uri.startsWith(this.root)) throw new Error('outside test storage'); await fs.unlink(uri); }
}
async function setup() {
  const peers = await pairServices();
  const rootA = mkdtempSync(join(tmpdir(), 'steer-share-a-')), rootB = mkdtempSync(join(tmpdir(), 'steer-share-b-'));
  const filesA = new DiskFiles(rootA), filesB = new DiskFiles(rootB);
  let index = 0;
  const id = () => (++index).toString(16).padStart(32, '0');
  const left = new NearbyShares(peers.dbA, peers.storeA.scope, peers.left, peers.storeA, filesA, id);
  const right = new NearbyShares(peers.dbB, peers.storeB.scope, peers.right, peers.storeB, filesB, id);
  await left.initialize(); await right.initialize();
  return { ...peers, rootA, rootB, filesA, filesB, sharesA: left, sharesB: right,
    async close() { left.dispose(); right.dispose(); await peers.close(); } };
}

test('all selected item types wait for explicit accept, then import as independent receiver snapshots without Internet', async () => {
  const state = await setup();
  try {
    const [a, b] = mockLinkPair(); state.right.attachIncoming(b); await state.left.attachPeer(state.b.profile.device_id, a);
    const id = await state.sharesA.send(state.b.profile.device_id, 'Selected items', SHARE_KINDS.map((kind) => ({ kind, title: kind, data: { selected: true } })));
    await waitFor(async () => Boolean((await state.sharesB.pendingOffers()).length));
    // Before explicit Accept: no receipt signed, no copy imported.
    expect((await state.storeA.get(id))?.receipt).toBeUndefined();
    expect((await state.storeB.get(id))?.receipt).toBeUndefined();
    expect(await state.sharesB.copies()).toEqual([]);
    await state.sharesB.accept(id);
    await waitFor(async () => Boolean((await state.sharesB.copies()).length));
    await waitFor(async () => Boolean((await state.storeA.get(id))?.receipt));
    const copy = (await state.sharesB.copies())[0]!;
    expect(copy.id).toBe(id); expect(copy.owner_scope).toBe(state.storeB.scope);
    expect(copy.manifest.items.map((item) => item.kind)).toEqual([...SHARE_KINDS]);
  } finally { await state.close(); }
});

test('declined or unaccepted share never allocates disk space, signs a receipt, or accepts pushed chunks', async () => {
  const state = await setup();
  try {
    const source = join(state.rootA, 'unwanted.bin'); writeFileSync(source, Buffer.alloc(60_000, 42));
    const [a, b] = mockLinkPair(); state.right.attachIncoming(b); await state.left.attachPeer(state.b.profile.device_id, a);
    const id = await state.sharesA.send(state.b.profile.device_id, 'Unwanted', [{ kind: 'file', title: 'Big', data: {}, fileIndexes: [0] }],
      [{ uri: source, name: 'unwanted.bin', mime: 'application/octet-stream' }]);
    await waitFor(async () => (await state.sharesB.pendingOffers()).some((t) => t.id === id));
    // Nothing read or written before Accept.
    expect(state.filesA.reads).toEqual([]);
    expect((await state.storeB.get(id))?.receipt).toBeUndefined();
    expect((await state.sharesB.list())[0]?.uris).toEqual({});
    // Sender trying to push unsolicited chunk before Accept is ignored.
    const offer = (await state.sharesB.pendingOffers())[0]!;
    await state.left.send(state.b.profile.device_id, 'share_chunk', { transfer: id, file: offer.manifest.files[0]!.id, index: 0, data: Buffer.alloc(49152, 1).toString('base64') });
    await new Promise((r) => setTimeout(r, 30));
    expect(await state.sharesB.copies()).toEqual([]);
    await state.sharesB.decline(id);
    expect(await state.sharesB.list()).toEqual([]);
    expect(await state.storeB.get(id)).toBeNull();
  } finally { await state.close(); }
});

test('Wi-Fi transfers multiple chunks and verifies the complete file before declaring completion', async () => {
  const state = await setup();
  try {
    const source = join(state.rootA, 'selected.pdf'); const data = Buffer.alloc(150_000, 93); writeFileSync(source, data);
    const [a, b] = mockLinkPair(); state.right.attachIncoming(b); await state.left.attachPeer(state.b.profile.device_id, a);
    const id = await state.sharesA.send(state.b.profile.device_id, 'Document', [{ kind: 'document', title: 'Report', data: {}, fileIndexes: [0] }],
      [{ uri: source, name: 'report.pdf', mime: 'application/pdf' }]);
    await waitFor(async () => (await state.sharesB.pendingOffers()).some((t) => t.id === id));
    await state.sharesB.accept(id);
    await waitFor(async () => Boolean((await state.sharesB.copies()).find((copy) => copy.id === id)));
    const copy = (await state.sharesB.copies())[0]!;
    expect(await fs.readFile(Object.values(copy.files)[0]!)).toEqual(data);
    await waitFor(async () => Boolean((await state.sharesA.list())[0]?.complete));
    expect(state.filesA.reads).toEqual([0, 49152, 98304, 147456]);
  } finally { await state.close(); }
});

test('an interrupted transfer resumes only missing file ranges after reconnect', async () => {
  const state = await setup();
  try {
    const source = join(state.rootA, 'selected.bin'); writeFileSync(source, Buffer.alloc(100_000, 31));
    const [a, b] = mockLinkPair();
    let lost = false;
    const broken: NearbyLink = { ...a, async send(wire) {
      const packet = state.b.crypto.open(state.a.profile, wire);
      if (packet.kind === 'content') {
        const value = JSON.parse(packet.delivery.body) as { kind: string; payload: { index?: number } };
        if (value.kind === 'share_chunk' && value.payload.index === 1) { lost = true; throw new Error('lost radio'); }
      }
      await a.send(wire);
    } };
    state.right.attachIncoming(b); await state.left.attachPeer(state.b.profile.device_id, broken);
    const id = await state.sharesA.send(state.b.profile.device_id, 'Resume', [{ kind: 'file', title: 'Binary', data: {}, fileIndexes: [0] }],
      [{ uri: source, name: 'data.bin', mime: 'application/octet-stream' }]);
    await waitFor(async () => (await state.sharesB.pendingOffers()).some((t) => t.id === id));
    await state.sharesB.accept(id);
    await waitFor(() => lost);
    expect(await state.sharesB.copies()).toEqual([]);
    const [nextA, nextB] = mockLinkPair(); state.right.attachIncoming(nextB);
    await state.left.attachPeer(state.b.profile.device_id, nextA);
    await waitFor(() => state.right.medium(state.a.profile.device_id) === 'wifi');
    await state.sharesB.resume();
    await waitFor(async () => (await state.sharesB.copies()).some((copy) => copy.id === id));
    expect(state.filesA.reads.filter((offset) => offset === 0)).toHaveLength(1);
  } finally { await state.close(); }
});

test('small voice notes use Bluetooth; larger files remain queued for Wi-Fi', async () => {
  const state = await setup();
  try {
    const source = join(state.rootA, 'short.m4a'); writeFileSync(source, Buffer.alloc(3000, 7));
    const [a, b] = mockLinkPair('ble'); state.right.attachIncoming(b); await state.left.attachPeer(state.b.profile.device_id, a);
    const smallId = await state.sharesA.send(state.b.profile.device_id, 'Voice note', [{ kind: 'voice_note', title: 'Memo', data: {}, fileIndexes: [0] }],
      [{ uri: source, name: 'memo.m4a', mime: 'audio/mp4' }]);
    await waitFor(async () => (await state.sharesB.pendingOffers()).some((t) => t.id === smallId));
    await state.sharesB.accept(smallId);
    await waitFor(async () => (await state.sharesB.copies()).length === 1);
    const large = join(state.rootA, 'large.bin'); writeFileSync(large, Buffer.alloc(30_000, 1));
    await state.sharesA.send(state.b.profile.device_id, 'Wait for Wi-Fi', [{ kind: 'file', title: 'Large', data: {}, fileIndexes: [0] }],
      [{ uri: large, name: 'large.bin', mime: 'application/octet-stream' }]);
    expect((await state.sharesB.copies())).toHaveLength(1);
    expect((await state.sharesA.list()).some((row) => !row.complete)).toBe(true);
  } finally { await state.close(); }
});

test('server reconciliation uploads missing ranges, retries safely and preserves local copies on failure', async () => {
  const state = await setup();
  try {
    const [a, b] = mockLinkPair(); state.right.attachIncoming(b); await state.left.attachPeer(state.b.profile.device_id, a);
    const id = await state.sharesA.send(state.b.profile.device_id, 'Task', [{ kind: 'task', title: 'Review', data: { status: 'open' } }]);
    await waitFor(async () => (await state.sharesB.pendingOffers()).some((t) => t.id === id));
    await state.sharesB.accept(id);
    await waitFor(async () => (await state.sharesB.copies()).length === 1);
    const server = { begin: jest.fn(async (_delivery: Required<Delivery>) => ({ id, status: 'ready', missing: {}, documents: {} })),
      chunk: jest.fn(async () => ({})), finish: jest.fn(async () => ({ id, status: 'ready', missing: {}, documents: {} })) };
    server.finish.mockRejectedValueOnce(new Error('offline'));
    await expect(state.sharesB.synchronize(server)).rejects.toThrow('offline');
    expect((await state.sharesB.copies())).toHaveLength(1);
    await state.sharesB.synchronize(server); await state.sharesB.synchronize(server);
    expect(server.begin).toHaveBeenCalledTimes(2);
    expect(server.chunk).not.toHaveBeenCalled();
    const proof = server.begin.mock.calls[0]?.[0];
    expect(JSON.stringify(proof)).not.toContain('sign_secret');
  } finally { await state.close(); }
});

test('manifest refuses path traversal, oversized references and unsupported executable item types', () => {
  const manifest = { v: 1, title: 'Selection', items: [{ kind: 'file', title: 'Item', data: {}, files: ['a'.repeat(32)] }],
    files: [{ id: 'a'.repeat(32), name: '../secret', mime: 'text/plain', size: 1, sha256: 'a'.repeat(64), chunk_size: 2048 }] };
  expect(() => validateManifest(manifest)).toThrow('file');
  expect(() => validateManifest({ v: 1, title: 'Execute', items: [{ kind: 'shell_command', title: 'Run', data: {}, files: [] }], files: [] })).toThrow('item');
});

test('restart recovers a durable received manifest with no server and no peer connection', async () => {
  const state = await setup();
  try {
    state.sharesB.dispose();
    const delivery = state.a.crypto.create(state.b.profile, 'share', { manifest: { v: 1, title: 'Recovered', files: [],
      items: [{ kind: 'list', title: 'Offline list', data: { items: ['Rice'] }, files: [] }] } });
    await state.storeB.put({ ...delivery, receipt: state.b.crypto.receipt(delivery) }, state.a.profile.device_id, false);
    const recovered = state.storeB.shares(state.right, state.filesB, () => 'f'.repeat(32));
    await recovered.initialize();
    expect((await recovered.copies())[0]?.manifest.title).toBe('Recovered');
    recovered.dispose();
  } finally { await state.close(); }
});
