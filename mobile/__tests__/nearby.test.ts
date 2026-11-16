import { Buffer } from 'buffer';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { b64, bytes, pairingCode, text, verifyCertificate } from '../src/nearby/crypto';
import { frame, FrameReader } from '../src/nearby/framing';
import { NearbyStore } from '../src/nearby/store';
import { mockLinkPair } from '../src/nearby/transport';
import { localAddress } from '../src/nearby/wifi';
import { classroomCopies, NearbyClassroom } from '../src/nearby/classroom';
import { NodeSqlite } from './helpers';
import { authority, identity, pairServices, waitFor } from './nearby-helpers';

// Real signing/encryption can exceed Jest's 5 s default on a loaded two-core PC.
const CRYPTO_TIMEOUT_MS = 30_000;

test('signed identity verifies against cached authority, expires and cannot be replaced by a peer QR authority', () => {
  const a = identity(1);
  expect(verifyCertificate(a.certificate, authority).user_id).toBe(a.profile.user_id);
  expect(() => verifyCertificate(a.certificate, { ...authority, public_key: b64(new Uint8Array(32)) })).toThrow();
  expect(() => verifyCertificate(a.certificate, authority, Date.now() + 4_000_000)).toThrow('expired');
}, CRYPTO_TIMEOUT_MS);

test('encrypted messages reveal no body, authenticate both devices and reject altered ciphertext/signatures', () => {
  const a = identity(1), b = identity(2), stranger = identity(3);
  const delivery = a.crypto.create(b.profile, 'text', { text: 'Private classroom notes' });
  const wire = a.crypto.seal(b.profile, { kind: 'content', delivery });
  expect(text(wire)).not.toContain('Private classroom notes');
  expect(b.crypto.open(a.profile, wire)).toEqual({ kind: 'content', delivery });
  expect(() => stranger.crypto.open(a.profile, wire)).toThrow();
  const parsed = JSON.parse(text(wire)) as { box: string };
  parsed.box = b64(new Uint8Array(Buffer.from(parsed.box, 'base64')).map((byte, index) => index === 10 ? byte ^ 1 : byte));
  expect(() => b.crypto.open(a.profile, bytes(JSON.stringify(parsed)))).toThrow('decryption');
  const forged = a.crypto.seal(b.profile, { kind: 'content', delivery: { ...delivery, body: delivery.body.replace('Private', 'Altered') } });
  expect(() => b.crypto.open(a.profile, forged)).toThrow('signature');
}, CRYPTO_TIMEOUT_MS);

test('pairing requires explicit matching code and refuses a changed peer key', async () => {
  const setup = await pairServices();
  try {
    await expect(setup.left.pair(setup.b.certificate, 'WRONG')).rejects.toThrow('pairing code');
    const other = identity(3);
    await setup.storeA.block(other.profile.user_id);
    await expect(setup.left.pair(other.certificate, pairingCode(setup.a.profile, other.profile))).rejects.toThrow('blocked');
  } finally { await setup.close(); }
}, CRYPTO_TIMEOUT_MS);

test('offline outbox delivers on connection, records recipient receipt, and replay does not duplicate history', async () => {
  const setup = await pairServices();
  try {
    const id = await setup.left.send(setup.b.profile.device_id, 'text', { text: 'Queued offline' });
    expect((await setup.storeA.get(id))?.receipt).toBeUndefined();
    const [leftLink, rightLink] = mockLinkPair();
    setup.right.attachIncoming(rightLink);
    await setup.left.attachPeer(setup.b.profile.device_id, leftLink);
    await waitFor(async () => Boolean((await setup.storeA.get(id))?.receipt));
    const stored = (await setup.storeA.get(id))!;
    expect(setup.a.crypto.verifyReceipt(stored, stored.receipt!, setup.b.profile)).toBe(true);
    await leftLink.send(setup.a.crypto.seal(setup.b.profile, { kind: 'content', delivery: { body: stored.body, signature: stored.signature } }));
    await waitFor(async () => (await setup.storeB.list()).length === 1);
    expect((await setup.storeB.list())[0]?.id).toBe(id);
    const server = { reconcile: jest.fn(async () => ({ id, conversation_id: 'canonical', share_id: null, duplicate: false })) };
    await setup.left.synchronize(server);
    await setup.left.synchronize(server);
    expect(server.reconcile).toHaveBeenCalledTimes(1);
  } finally { await setup.close(); }
}, CRYPTO_TIMEOUT_MS);

test('unpaired devices are refused even on an incoming transport connection', async () => {
  const setup = await pairServices();
  try {
    await setup.storeB.unpair(setup.a.profile.device_id);
    const [leftLink, rightLink] = mockLinkPair();
    setup.right.attachIncoming(rightLink);
    await setup.left.attachPeer(setup.b.profile.device_id, leftLink);
    await setup.left.send(setup.b.profile.device_id, 'text', { text: 'Must be refused' });
    await new Promise<void>((resolve) => setTimeout(resolve, 30));
    expect(await setup.storeB.list()).toEqual([]);
  } finally { await setup.close(); }
}, CRYPTO_TIMEOUT_MS);

test('offline blocks persist through a server refresh and prevent sending or pairing', async () => {
  const setup = await pairServices();
  try {
    await setup.left.block(setup.b.profile.user_id);
    await setup.storeA.replaceBlocks([]);
    expect(await setup.storeA.pendingBlocks()).toEqual([setup.b.profile.user_id]);
    await expect(setup.left.send(setup.b.profile.device_id, 'text', { text: 'Blocked' })).rejects.toThrow('blocked');
  } finally { await setup.close(); }
}, CRYPTO_TIMEOUT_MS);

test('Bluetooth carries short messages, refuses large frames and never carries calls or live quizzes', async () => {
  const setup = await pairServices();
  try {
    const [leftLink, rightLink] = mockLinkPair('ble');
    setup.right.attachIncoming(rightLink);
    await setup.left.attachPeer(setup.b.profile.device_id, leftLink);
    const id = await setup.left.send(setup.b.profile.device_id, 'text', { text: 'Short Bluetooth message' });
    await waitFor(async () => Boolean((await setup.storeA.get(id))?.receipt));
    await expect(setup.left.send(setup.b.profile.device_id, 'text', { text: 'x'.repeat(8000) })).rejects.toThrow('Wi-Fi');
    await expect(setup.left.send(setup.b.profile.device_id, 'signal', { type: 'invite' })).rejects.toThrow('Wi-Fi');
  } finally { await setup.close(); }
}, CRYPTO_TIMEOUT_MS);

test('received classroom notes are a separate local copy owned by the receiver', async () => {
  const setup = await pairServices();
  try {
    const [leftLink, rightLink] = mockLinkPair(); setup.right.attachIncoming(rightLink);
    await setup.left.attachPeer(setup.b.profile.device_id, leftLink);
    const id = await setup.left.send(setup.b.profile.device_id, 'bundle', { bundle: { kind: 'notes', title: 'Lesson',
      owner_id: setup.a.profile.user_id, version: 99, code: 'DANGER', payload: { text: 'Learn offline' } } });
    await waitFor(async () => Boolean((await setup.storeA.get(id))?.receipt));
    const copies = await classroomCopies(setup.storeB, setup.b.profile.user_id);
    expect(copies[0]).toEqual({ id, owner_id: setup.b.profile.user_id, kind: 'notes', title: 'Lesson', payload: { text: 'Learn offline' }, version: 1 });
    expect((await setup.storeA.get(id))?.synced).toBe(true);
  } finally { await setup.close(); }
}, CRYPTO_TIMEOUT_MS);

test('local Wi-Fi quiz accepts one response per student and reveals no other student answer', async () => {
  const setup = await pairServices();
  const teacher = new NearbyClassroom(setup.left, 'a'.repeat(32), setup.a.profile.device_id, setup.a.profile.device_id);
  const student = new NearbyClassroom(setup.right, 'a'.repeat(32), setup.a.profile.device_id, setup.b.profile.device_id);
  try {
    const [leftLink, rightLink] = mockLinkPair(); setup.right.attachIncoming(rightLink);
    await setup.left.attachPeer(setup.b.profile.device_id, leftLink);
    teacher.addStudent(setup.b.profile.device_id);
    await teacher.ask({ id: 'q1', prompt: 'Two plus two?', choices: ['3', '4'] });
    await waitFor(() => student.currentQuestion?.id === 'q1');
    await student.answer(1);
    await waitFor(() => teacher.responses.length === 1);
    await expect(student.answer(0)).rejects.toThrow('one answer');
    expect(teacher.responses[0]?.choice).toBe(1);
    expect(student.responses).toEqual([]);
  } finally { teacher.dispose(); student.dispose(); await setup.close(); }
}, CRYPTO_TIMEOUT_MS);

test('journal survives disk reopen, deduplicates and partitions accounts', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'steer-nearby-'));
  const path = join(directory, 'journal.sqlite');
  const a = identity(1), b = identity(2);
  const delivery = a.crypto.create(b.profile, 'text', { text: 'Durable' });
  let db = new NodeSqlite(path);
  let store = new NearbyStore(db, 'account-one'); await store.initialize();
  expect(await store.put(delivery, b.profile.device_id, true)).toBe(true);
  await db.closeAsync();
  db = new NodeSqlite(path); store = new NearbyStore(db, 'account-one');
  expect(await store.put(delivery, b.profile.device_id, true)).toBe(false);
  expect(await new NearbyStore(db, 'account-two').list()).toEqual([]);
  expect((await store.list())[0]?.body).toBe(delivery.body);
  await db.closeAsync();
}, CRYPTO_TIMEOUT_MS);

test('stream decoder handles split/coalesced frames and refuses attacker-controlled lengths', () => {
  const messages: string[] = [];
  const reader = new FrameReader((value) => messages.push(text(value)), 100);
  const encoded = frame(bytes('One'), 100);
  reader.push(encoded.slice(0, 2)); reader.push(encoded.slice(2));
  reader.push(new Uint8Array([...frame(bytes('Two')), ...frame(bytes('Three'))]));
  expect(messages).toEqual(['One', 'Two', 'Three']);
  expect(() => reader.push(new Uint8Array([255, 255, 255, 255]))).toThrow('length');
});

test('Wi-Fi discovery never connects to public or loopback IPs', () => {
  for (const host of ['10.0.0.2', '192.168.1.4', '172.20.10.2', 'fe80::1234']) expect(localAddress(host)).toBe(true);
  for (const host of ['8.8.8.8', '127.0.0.1', '169.255.1.1', 'evil.example', '192.168.1.999']) expect(localAddress(host)).toBe(false);
});

test('closed links clear the connection and canonical server history overrides edits without duplicating IDs', async () => {
  const setup = await pairServices();
  try {
    const [left, right] = mockLinkPair(); setup.right.attachIncoming(right);
    await setup.left.attachPeer(setup.b.profile.device_id, left);
    const id = await setup.left.send(setup.b.profile.device_id, 'text', { text: 'Original' });
    await waitFor(async () => Boolean((await setup.storeA.get(id))?.receipt));
    await setup.storeA.cacheHistory('room', [{ id, conversation_id: 'room', user_id: setup.a.profile.user_id,
      text: 'Edited online', created_at: new Date().toISOString(), deleted_at: null }]);
    const history = await setup.storeA.history(setup.a.profile.user_id, setup.b.profile.user_id, 'room');
    expect(history).toHaveLength(1); expect(history[0]?.text).toBe('Edited online');
    await left.close();
    expect(setup.left.medium(setup.b.profile.device_id)).toBeNull();
    expect(setup.right.medium(setup.a.profile.device_id)).toBeNull();
  } finally { await setup.close(); }
}, CRYPTO_TIMEOUT_MS);
