/* Two simulated phones (Amara and Bayo) run the REAL nearby code: pairing, encrypted messages, file sharing,
   calls and server sync. Only the radio, phone storage, WebRTC media and the STEER server are in-memory fakes. */
import { Buffer } from 'buffer';
import nacl from 'tweetnacl';
import { bytes, newIdentity, pairingCode, text, type Content, type Identity } from '../src/nearby/crypto';
import { executeCallClientAction } from '../src/nearby/call-actions';
import type { ShareServer } from '../src/nearby/shares';
import { Air, connect, FakeServer, pairPhones, pause, phone, random, settle, sha256, until, type Phone, type Packet } from './nearby-sim';

jest.setTimeout(120_000); // real Ed25519 + XSalsa20 on every frame; slow 2-core PC

let server: FakeServer, air: Air, amara: Phone, bayo: Phone;
const phones: Phone[] = [];
async function newPhone(user: string, options?: Parameters<typeof phone>[3]) { const p = await phone(server, air, user, options); phones.push(p); return p; }
beforeEach(async () => { server = new FakeServer(); air = new Air(); amara = await newPhone('amara'); bayo = await newPhone('bayo'); });
afterEach(async () => { for (const p of phones.splice(0)) await p.close().catch(() => {}); });

/** What the receiving phone would decrypt from a sniffed packet (null if it is not a readable content frame). */
function peek(packet: Packet, receiver: Phone, sender: Phone): Content | null {
  if (packet.from !== sender.user || packet.to !== receiver.user) return null;
  try {
    const opened = receiver.service.crypto.open(sender.identity, packet.data);
    return opened.kind === 'content' ? JSON.parse(opened.delivery.body) as Content : null;
  } catch { return null; }
}
function flipByte(data: Uint8Array): Uint8Array {
  const envelope = JSON.parse(text(data)) as { box: string };
  const box = Buffer.from(envelope.box, 'base64'); box[box.length - 7]! ^= 1;
  return bytes(JSON.stringify({ ...envelope, box: box.toString('base64') }));
}
const texts = async (p: Phone) => (await p.store.list()).filter((row) => row.kind === 'text');
const delivered = async (p: Phone, id: string) => Boolean((await p.store.get(id))?.receipt);
const now = () => Math.floor(Date.now() / 1000);
const certOf = (cert: { body: string }) => JSON.parse(cert.body) as Identity;

describe('pairing two phones', () => {
  test('QR certificates from the signing authority + the same comparison code on both screens pair the phones both ways', async () => {
    expect(await amara.service.isPaired(bayo.device)).toBe(false);
    const code = await pairPhones(amara, bayo);
    expect(code).toMatch(/^[0-9A-F]{12}$/);
    expect(pairingCode(bayo.identity, amara.identity)).toBe(code); // symmetric: both screens show the same code
    expect(await amara.service.isPaired(bayo.device)).toBe(true);
    expect(await bayo.service.isPaired(amara.device)).toBe(true);
    await amara.service.pair(bayo.certificate, code); // scanning again is harmless
    expect(await amara.store.peers()).toHaveLength(1);
  });

  test('refuses a wrong code, a blocked user, expired / future / foreign / altered certificates, and pairing with yourself', async () => {
    const code = pairingCode(amara.identity, bayo.identity);
    const wrong = code.slice(0, 11) + (code.endsWith('A') ? 'B' : 'A');
    await expect(amara.service.pair(bayo.certificate, wrong)).rejects.toThrow('Compare the pairing code');
    await expect(amara.service.pair(bayo.certificate, '')).rejects.toThrow('Compare the pairing code');

    const chidi = await newPhone('chidi');
    await amara.service.block('chidi');
    await expect(amara.service.pair(chidi.certificate, pairingCode(amara.identity, chidi.identity))).rejects.toThrow('blocked');

    const keys = newIdentity(random);
    const expired = server.issue('dayo', keys, { issued_at: now() - 91 * 86400, expires_at: now() - 60 });
    const future = server.issue('dayo', keys, { issued_at: now() + 3600 });
    const foreign = server.issue('dayo', keys, {}, nacl.sign.keyPair());
    const valid = server.issue('dayo', keys);
    const altered = { ...valid, body: valid.body.replace('"user_id":"dayo"', '"user_id":"bayo"') };
    for (const [cert, error] of [[expired, 'expired'], [future, 'expired'], [foreign, 'Untrusted'], [altered, 'Untrusted']] as const) {
      await expect(amara.service.pair(cert, pairingCode(amara.identity, certOf(cert)))).rejects.toThrow(error);
    }

    await expect(amara.service.pair(amara.certificate, pairingCode(amara.identity, amara.identity))).rejects.toThrow('Pair another user');
    const amaraTablet = await newPhone('amara');
    await expect(amara.service.pair(amaraTablet.certificate, pairingCode(amara.identity, amaraTablet.identity))).rejects.toThrow('Pair another user');
    expect(await amara.store.peers()).toEqual([]); // nothing was stored by any refused attempt

    await pairPhones(amara, bayo);
    const swapped = newIdentity(random); swapped.device_id = bayo.device; // same phone ID, different keys
    const impostor = server.issue('bayo', swapped);
    await expect(amara.service.pair(impostor, pairingCode(amara.identity, certOf(impostor)))).rejects.toThrow('Unpair before changing peer keys');
  });

  test('once a paired phone certificate expires, nothing more is sent to it', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    expect(await amara.service.activeDeviceForUser('bayo')).toEqual({ device_id: bayo.device, medium: 'wifi' });
    const later = Date.now() + 91 * 86400_000;
    const clock = jest.spyOn(Date, 'now').mockReturnValue(later);
    try {
      await expect(amara.service.send(bayo.device, 'text', { text: 'Still there?' })).rejects.toThrow('expired');
      expect(await amara.service.activeDeviceForUser('bayo')).toBeNull();
    } finally { clock.mockRestore(); }
  });
});

describe('encrypted messages', () => {
  test('text both ways over Wi-Fi: delivered, receipted on both phones, and unreadable on the air', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    const first = await amara.service.send(bayo.device, 'text', { text: 'Hi Bayo, revision notes at 4?' });
    await pause(5);
    const reply = await bayo.service.send(amara.device, 'text', { text: 'Yes, see you in the library' });
    await until(async () => await delivered(amara, first) && await delivered(bayo, reply), 'both receipts');

    expect(bayo.received.map((c) => [c.kind, c.from_user, c.to_user, c.payload.text]))
      .toContainEqual(['text', 'amara', 'bayo', 'Hi Bayo, revision notes at 4?']);
    expect(amara.received.map((c) => [c.kind, c.from_user, c.payload.text])).toContainEqual(['text', 'bayo', 'Yes, see you in the library']);
    const stored = (await amara.store.get(first))!;
    expect(amara.service.crypto.verifyReceipt(stored, stored.receipt!, bayo.identity)).toBe(true);

    for (const p of [amara, bayo]) {
      const other = p === amara ? 'bayo' : 'amara';
      const history = await p.store.history(p.user, other);
      expect(history.map((m) => [m.user_id, m.text, m.delivered])).toEqual([
        ['amara', 'Hi Bayo, revision notes at 4?', true], ['bayo', 'Yes, see you in the library', true]]);
    }
    const onAir = air.sniffed.map((packet) => text(packet.data)).join('\n');
    expect(air.sniffed.length).toBeGreaterThan(3);
    for (const secret of ['revision notes', 'library', '"amara"', '"bayo"', '"text"']) expect(onAir).not.toContain(secret);
  });

  test('Bluetooth carries short messages both ways in 20-byte pieces and refuses large ones', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo, 'ble');
    const one = await amara.service.send(bayo.device, 'text', { text: 'Bus is late' });
    const two = await bayo.service.send(amara.device, 'text', { text: 'OK, waiting' });
    await until(async () => await delivered(amara, one) && await delivered(bayo, two), 'BLE receipts');
    await expect(amara.service.send(bayo.device, 'text', { text: 'x'.repeat(9000) })).rejects.toThrow('Wi-Fi');
    expect(air.sniffed.every((packet) => packet.medium === 'ble')).toBe(true);
  });

  test('a tampered frame is refused and the link dropped; the genuine message still arrives once after reconnecting', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    air.tamper = (packet) => peek(packet, bayo, amara)?.kind === 'text' ? flipByte(packet.data) : null;
    const id = await amara.service.send(bayo.device, 'text', { text: 'Exam room changed to B12' });
    await until(() => bayo.service.medium(amara.device) === null, 'Bayo drops the tampered link');
    expect(await texts(bayo)).toEqual([]); expect(bayo.received).toEqual([]);
    expect(await delivered(amara, id)).toBe(false);

    air.tamper = () => null;
    await connect(amara, bayo);
    await until(() => delivered(amara, id), 'redelivery after reconnect');
    expect((await texts(bayo)).map((row) => row.id)).toEqual([id]);
  });

  test('forged frames: an unpaired phone cannot pose as a paired one, and replayed frames never duplicate', async () => {
    const mallory = await newPhone('mallory'); // valid certificate from the same server, but never paired with Bayo
    await pairPhones(amara, bayo); await connect(amara, bayo);
    const genuine = await amara.service.send(bayo.device, 'text', { text: 'Genuine' });
    await until(() => delivered(amara, genuine), 'genuine delivered');
    const captured = air.sniffed.find((packet) => peek(packet, bayo, amara)?.kind === 'text')!;

    await mallory.wifi.discover(() => {}, () => {});
    const attempts: [string, Uint8Array][] = [];
    // 1) Mallory encrypts with her own keys but writes Amara's device ID in the header.
    const own = mallory.service.crypto.seal(bayo.identity, { kind: 'content', delivery: mallory.service.crypto.create(bayo.identity, 'text', { text: 'Send me your PIN' }) });
    attempts.push(['header claims Amara', bytes(JSON.stringify({ ...JSON.parse(text(own)), from: amara.device }))]);
    // 2) Mallory talks honestly as herself: she is simply not paired.
    attempts.push(['unpaired sender', own]);
    // 3) Garbage that is not even an envelope.
    attempts.push(['garbage', random(300)]);
    for (const [, wire] of attempts) {
      const link = await mallory.wifi.connect(bayo.wifi.peer);
      await link.send(wire);
      await until(() => air.live('mallory', 'bayo') === 0, 'Bayo hangs up on the forger');
    }
    // 4) Replay of Amara's captured genuine frame, twice: authentic, but never stored or shown twice.
    for (let i = 0; i < 2; i++) { const link = await mallory.wifi.connect(bayo.wifi.peer); await link.send(captured.data); }
    await settle(80);
    expect((await texts(bayo)).map((row) => [row.id, JSON.parse(row.body).payload.text])).toEqual([[genuine, 'Genuine']]);
    expect(bayo.received.filter((c) => c.kind === 'text')).toHaveLength(1);
    expect(JSON.stringify(await bayo.store.list())).not.toContain('PIN');
  });

  test('a frame lost in the air keeps the message queued; it is delivered exactly once after reconnecting', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    let lost = 0;
    air.drop = (packet) => { if (!lost && peek(packet, bayo, amara)?.kind === 'text') { lost += 1; return true; } return false; };
    const id = await amara.service.send(bayo.device, 'text', { text: 'Did this arrive?' });
    await settle(60);
    expect(lost).toBe(1); expect(await texts(bayo)).toEqual([]); expect(await delivered(amara, id)).toBe(false);
    expect(air.live('amara', 'bayo')).toBe(1); // still connected: the loss was silent

    await air.cut(); await connect(amara, bayo);
    await until(() => delivered(amara, id), 'queued message delivered');
    await air.cut(); await connect(bayo, amara); // meeting again (Bayo dials this time) re-sends nothing
    await settle(60);
    expect((await texts(bayo)).map((row) => row.id)).toEqual([id]);
  });

  test('messages written while apart are delivered both ways when the phones meet again', async () => {
    await pairPhones(amara, bayo);
    const a1 = await amara.service.send(bayo.device, 'text', { text: 'Offline one' }); await pause(5);
    const a2 = await amara.service.send(bayo.device, 'text', { text: 'Offline two' }); await pause(5);
    const b1 = await bayo.service.send(amara.device, 'text', { text: 'Offline reply' }); await pause(5);
    await connect(amara, bayo);
    await until(async () => (await Promise.all([delivered(amara, a1), delivered(amara, a2), delivered(bayo, b1)])).every(Boolean), 'all queued delivered');

    await air.walkAway('bayo');
    await until(() => amara.service.medium(bayo.device) === null, 'Amara notices Bayo left');
    const late = await amara.service.send(bayo.device, 'text', { text: 'Where did you go?' });
    air.comeBack('bayo'); await connect(bayo, amara);
    await until(() => delivered(amara, late), 'late message delivered');
    expect((await bayo.store.history('bayo', 'amara')).map((m) => m.text)).toEqual(['Offline one', 'Offline two', 'Offline reply', 'Where did you go?']);
  });

  test('activeDeviceForUser prefers Wi-Fi, falls back to Bluetooth and forgets a phone that left', async () => {
    await pairPhones(amara, bayo);
    expect(await amara.service.activeDeviceForUser('bayo')).toBeNull();
    await connect(amara, bayo, 'ble');
    expect(await amara.service.activeDeviceForUser('bayo')).toEqual({ device_id: bayo.device, medium: 'ble' });
    await connect(amara, bayo, 'wifi');
    expect(await amara.service.activeDeviceForUser('bayo')).toEqual({ device_id: bayo.device, medium: 'wifi' });
    expect(await amara.service.activeDeviceForUser('mallory')).toBeNull();
    await air.walkAway('bayo');
    await until(async () => (await amara.service.activeDeviceForUser('bayo')) === null, 'Bayo forgotten');
  });
});

describe('file sharing', () => {
  const pack = () => ({ notes: random(1_200), photo: random(70_000), lecture: random(1_000_000) });
  async function sendPack(files = pack()) {
    const uris = [amara.files.pick('notes.txt', files.notes), amara.files.pick('board.jpg', files.photo), amara.files.pick('lecture.mp4', files.lecture)];
    const id = await amara.shares.send(bayo.device, 'Week 3 pack', [
      { kind: 'document', title: 'Notes', data: { pages: 2 }, fileIndexes: [0] },
      { kind: 'image', title: 'Board photo', data: {}, fileIndexes: [1] },
      { kind: 'file', title: 'Lecture', data: { minutes: 12 }, fileIndexes: [2] }],
    [{ uri: uris[0]!, name: 'notes.txt', mime: 'text/plain' }, { uri: uris[1]!, name: 'board.jpg', mime: 'image/jpeg' },
      { uri: uris[2]!, name: 'lecture.mp4', mime: 'video/mp4' }]);
    return { id, files };
  }
  const row = async (p: Phone, id: string) => (await p.shares.list()).find((transfer) => transfer.id === id);
  const acceptOnBayo = async (id: string) => {
    await until(async () => (await bayo.shares.pendingOffers()).some((t) => t.id === id), `Bayo sees offer ${id}`, 20_000);
    await bayo.shares.accept(id);
  };
  const received = async (id: string) => (await bayo.shares.copies()).find((copy) => copy.id === id);
  const chunkOf = (packet: Packet) => { const c = peek(packet, bayo, amara); return c?.kind === 'share_chunk' ? c.payload as { file: string; index: number } : null; };
  const shareServer = (user: string): ShareServer => ({
    begin: (delivery) => server.request(user, '/v1/share/import', { method: 'POST', body: delivery }),
    chunk: (t, f, i, data) => server.request(user, `/v1/share/import/${t}/files/${f}/chunks/${i}`, { method: 'PUT', body: { data } }),
    finish: (t) => server.request(user, `/v1/share/import/${t}/finish`, { method: 'POST' }),
  });

  test('three files (one of 1 MB in 21 chunks) arrive intact; the list goes queued -> sent -> received -> synced', async () => {
    await pairPhones(amara, bayo);
    const { id, files } = await sendPack(); // written while apart: queued
    expect(await row(amara, id)).toMatchObject({ outgoing: true, complete: false, synced: false });
    await connect(amara, bayo);
    await acceptOnBayo(id);
    await until(async () => Boolean(await received(id)), 'Bayo has the whole pack', 60_000);
    const copy = (await received(id))!;
    const originals = [files.notes, files.photo, files.lecture];
    copy.manifest.files.forEach((file, index) => {
      const got = bayo.files.disk.get(copy.files[file.id]!)!;
      expect(got.equals(Buffer.from(originals[index]!))).toBe(true);
      expect(file.sha256).toBe(sha256(originals[index]!));
      expect(file.chunk_size).toBe(49152);
    });
    expect(copy.manifest.items.map((item) => [item.kind, item.title, item.data])).toEqual([
      ['document', 'Notes', { pages: 2 }], ['image', 'Board photo', {}], ['file', 'Lecture', { minutes: 12 }]]);
    // every chunk read exactly once on a clean link: 1 + 2 + 21
    expect(amara.files.reads).toHaveLength(24);
    expect(new Set(amara.files.reads.map((r) => `${r.uri}@${r.offset}`)).size).toBe(24);

    await until(async () => Boolean((await row(amara, id))?.complete), 'Amara sees it as sent');
    expect(await row(amara, id)).toMatchObject({ outgoing: true, complete: true, synced: true });
    expect(await row(bayo, id)).toMatchObject({ outgoing: false, complete: true, synced: false });

    await bayo.shares.synchronize(shareServer('bayo'));
    expect(await row(bayo, id)).toMatchObject({ complete: true, synced: true });
    copy.manifest.files.forEach((file, index) => expect(server.file(id, file.id).equals(Buffer.from(originals[index]!))).toBe(true));
    const calls = server.log.length;
    await bayo.shares.synchronize(shareServer('bayo'));
    expect(server.log.length).toBe(calls); // already synced: nothing re-uploaded
    expect(server.log.filter((entry) => entry.path.includes('/chunks/'))).toHaveLength(24);
  });

  test('a disconnect mid-transfer resumes from the missing chunks only', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    const { id, files } = await sendPack();
    await acceptOnBayo(id);
    await until(() => bayo.files.writes.length >= 6, 'some chunks received', 60_000);
    await air.cut();
    const before = new Set(bayo.files.writes.map((w) => `${w.uri.split('/').pop()}@${w.offset}`));
    const readsBefore = amara.files.reads.length;
    await settle(40);
    expect(await received(id)).toBeUndefined();
    expect(await row(bayo, id)).toMatchObject({ complete: false });
    await bayo.shares.resume(); // nobody in range: nothing to do, no error

    await connect(amara, bayo);
    await bayo.shares.resume(); // the app does this on (re)connect and every 10 s
    await until(async () => Boolean(await received(id)), 'transfer finished after resume', 60_000);
    const copy = (await received(id))!;
    expect(bayo.files.disk.get(copy.files[copy.manifest.files[2]!.id]!)!.equals(Buffer.from(files.lecture))).toBe(true);
    // Amara never re-read a chunk Bayo already had stored (keys: file id @ offset; URIs end with the file id).
    const key = (uri: string, offset: number) => `${uri.split('/').pop()}@${offset}`;
    const reread = amara.files.reads.slice(readsBefore).map((r) => key(r.uri, r.offset)).filter((k) => before.has(k));
    expect(reread).toEqual([]);
  });

  test('a single chunk lost in the air (link still up) stalls only until resume, which re-requests just that chunk', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    const lecture = random(1_000_000);
    const uri = amara.files.pick('lecture.mp4', lecture);
    let dropped = 0;
    air.drop = (packet) => { if (!dropped && chunkOf(packet)?.index === 3) { dropped += 1; return true; } return false; };
    const id = await amara.shares.send(bayo.device, 'Lecture', [{ kind: 'file', title: 'Lecture', data: {}, fileIndexes: [0] }],
      [{ uri, name: 'lecture.mp4', mime: 'video/mp4' }]);
    await acceptOnBayo(id);
    await until(() => bayo.files.writes.length === 15, 'first batch minus the lost chunk', 60_000);
    await settle(60);
    expect(bayo.files.writes).toHaveLength(15); // stalled: waiting for chunk 3
    expect(air.live('amara', 'bayo')).toBe(1);

    await bayo.shares.resume();
    await until(async () => Boolean(await received(id)), 'complete after resume', 60_000);
    const offsets = amara.files.reads.map((r) => r.offset / 49152);
    expect(offsets.filter((i) => i === 3)).toHaveLength(2);
    expect(offsets).toHaveLength(22); // 21 chunks + the one resend
    const copy = (await received(id))!;
    expect(sha256(bayo.files.disk.get(Object.values(copy.files)[0]!)!)).toBe(sha256(lecture));
  });

  test('integrity: a chunk altered in transit is refused; a file that does not match its checksum is never handed over', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    const photo = random(120_000);
    let altered = 0;
    air.tamper = (packet) => { if (!altered && chunkOf(packet)?.index === 1) { altered += 1; return flipByte(packet.data); } return null; };
    const id = await amara.shares.send(bayo.device, 'Photo', [{ kind: 'image', title: 'Photo', data: {}, fileIndexes: [0] }],
      [{ uri: amara.files.pick('p.jpg', photo), name: 'p.jpg', mime: 'image/jpeg' }]);
    await acceptOnBayo(id);
    await until(() => bayo.service.medium(amara.device) === null, 'Bayo drops the link carrying the altered chunk');
    expect(bayo.files.writes.map((w) => w.offset)).not.toContain(49152);
    await connect(amara, bayo); await bayo.shares.resume();
    await until(async () => Boolean(await received(id)), 'complete with genuine chunks');
    expect(sha256(bayo.files.disk.get(Object.values((await received(id))!.files)[0]!)!)).toBe(sha256(photo));

    // The sender's staged copy is damaged after the manifest (with its SHA-256) was signed.
    await air.cut();
    const doc = random(100_000);
    const bad = await amara.shares.send(bayo.device, 'Damaged', [{ kind: 'document', title: 'Doc', data: {}, fileIndexes: [0] }],
      [{ uri: amara.files.pick('d.pdf', doc), name: 'd.pdf', mime: 'application/pdf' }]);
    const staged = Object.values((await row(amara, bad))!.uris)[0]!;
    amara.files.disk.get(staged)![500]! ^= 0xff;
    const writes = bayo.files.writes.length;
    await connect(amara, bayo);
    await acceptOnBayo(bad);
    await until(() => bayo.files.writes.length === writes + 3, 'all 3 chunks of the damaged file written');
    await settle(60);
    expect(await received(bad)).toBeUndefined();
    expect(await row(bayo, bad)).toMatchObject({ complete: false });
    expect(await row(amara, bad)).toMatchObject({ complete: false });
  });

  test('one transfer failing its checksum does not stall other transfers or stop Nearby from starting again', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    const good = random(200_000);
    let dropped = 0;
    air.drop = (packet) => { if (!dropped && chunkOf(packet)?.index === 2) { dropped += 1; return true; } return false; };
    const goodId = await amara.shares.send(bayo.device, 'Good', [{ kind: 'file', title: 'Good', data: {}, fileIndexes: [0] }],
      [{ uri: amara.files.pick('good.bin', good), name: 'good.bin', mime: 'application/octet-stream' }]);
    await acceptOnBayo(goodId);
    await until(() => bayo.files.writes.length === 4, 'good transfer stalls on its lost chunk');
    await air.cut();
    const badId = await amara.shares.send(bayo.device, 'Bad', [{ kind: 'file', title: 'Bad', data: {}, fileIndexes: [0] }],
      [{ uri: amara.files.pick('bad.bin', random(100_000)), name: 'bad.bin', mime: 'application/octet-stream' }]);
    amara.files.disk.get(Object.values((await row(amara, badId))!.uris)[0]!)![9]! ^= 0xff; // sent bytes != signed SHA-256
    await connect(amara, bayo);
    await acceptOnBayo(badId);
    await until(() => bayo.files.writes.length === 7, 'bad transfer fully written');
    await settle(40);

    await bayo.shares.resume(); // must still pick up the older, healthy transfer
    await until(async () => Boolean(await received(goodId)), 'good transfer completes');
    expect(await received(badId)).toBeUndefined();
    const restarted = bayo.store.shares(bayo.service, bayo.files, () => 'f'.repeat(32)); // app restart
    try { await restarted.initialize(); } finally { restarted.dispose(); }
    expect(sha256(bayo.files.disk.get(Object.values((await received(goodId))!.files)[0]!)!)).toBe(sha256(good));
    await bayo.shares.remove(badId); // the person can still delete the damaged one
    expect(await row(bayo, badId)).toBeUndefined();
  });

  test('Bluetooth carries a small voice note; a large file waits and finishes once Wi-Fi appears', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo, 'ble');
    const memo = random(3_000), video = random(200_000);
    const small = await amara.shares.send(bayo.device, 'Memo', [{ kind: 'voice_note', title: 'Memo', data: {}, fileIndexes: [0] }],
      [{ uri: amara.files.pick('memo.m4a', memo), name: 'memo.m4a', mime: 'audio/mp4' }]);
    await acceptOnBayo(small);
    await until(async () => Boolean(await received(small)), 'voice note over Bluetooth');
    const large = await amara.shares.send(bayo.device, 'Video', [{ kind: 'file', title: 'Video', data: {}, fileIndexes: [0] }],
      [{ uri: amara.files.pick('v.mp4', video), name: 'v.mp4', mime: 'video/mp4' }]);
    await settle(60);
    expect(await row(bayo, large)).toBeUndefined(); // not even the manifest goes over Bluetooth
    expect(air.sniffed.every((packet) => packet.medium === 'ble')).toBe(true);

    await connect(amara, bayo, 'wifi');
    await acceptOnBayo(large);
    await until(async () => Boolean(await received(large)), 'video over Wi-Fi', 60_000);
    expect(sha256(bayo.files.disk.get(Object.values((await received(large))!.files)[0]!)!)).toBe(sha256(video));
    expect(sha256(bayo.files.disk.get(Object.values((await received(small))!.files)[0]!)!)).toBe(sha256(memo));
  });
});

describe('nearby call', () => {
  async function ringing(video = false) {
    await amara.calls.start(bayo.device, video);
    await until(() => bayo.calls.state.status === 'ringing', 'Bayo rings');
  }
  test('invite rings with no media; accept opens media; offer, answer and ICE cross the encrypted link; hang-up ends both', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    await ringing(true);
    expect(bayo.calls.state).toMatchObject({ status: 'ringing', incoming: true, video: true, peer: amara.device });
    expect(amara.calls.state).toMatchObject({ status: 'ringing', incoming: false, peer: bayo.device });
    await settle(40);
    expect(amara.rtc.media).toEqual([]); expect(bayo.rtc.media).toEqual([]); // no microphone/camera before accept

    await bayo.calls.accept();
    expect(bayo.rtc.media).toEqual([{ video: true }]);
    await until(() => amara.calls.state.status === 'active' && bayo.calls.state.status === 'active', 'both active');
    expect(amara.rtc.media).toEqual([{ video: true }]);
    const [callerPeer, calleePeer] = [amara.rtc.peers[0]!, bayo.rtc.peers[0]!];
    expect([callerPeer.local?.type, callerPeer.remote?.type, calleePeer.remote?.type, calleePeer.local?.type]).toEqual(['offer', 'answer', 'offer', 'answer']);
    expect(calleePeer.remote).toEqual(callerPeer.local); expect(callerPeer.remote).toEqual(calleePeer.local);
    // Only local host candidates crossed; the public (srflx) one never left the phone.
    expect(callerPeer.received.map((c) => c.candidate)).toEqual([`candidate:1 1 udp 2122260223 ${bayo.wifi.host} 50000 typ host`]);
    expect(calleePeer.received.map((c) => c.candidate)).toEqual([`candidate:1 1 udp 2122260223 ${amara.wifi.host} 50000 typ host`]);
    const types = (from: Phone, to: Phone) => air.sniffed.map((packet) => peek(packet, to, from)).filter((c) => c?.kind === 'signal').map((c) => c!.payload.type);
    expect(types(amara, bayo)).toEqual(expect.arrayContaining(['invite', 'ice', 'offer']));
    expect(types(bayo, amara)).toEqual(expect.arrayContaining(['accept', 'ice', 'answer']));
    expect(types(amara, bayo).indexOf('invite')).toBe(0);

    await amara.calls.hangup();
    await until(() => bayo.calls.state.status === 'ended', 'Bayo sees the hang-up');
    expect(amara.calls.state.status).toBe('ended');
    expect(callerPeer.closed && calleePeer.closed).toBe(true);
  });

  test('declining, or the caller cancelling, never opens the microphone or camera on either phone', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    await ringing(true);
    await bayo.calls.hangup(); // decline
    await until(() => amara.calls.state.status === 'ended', 'caller sees decline');
    await ringing(false);
    await amara.calls.hangup(); // caller gives up
    await until(() => bayo.calls.state.status === 'ended', 'callee stops ringing');
    expect(amara.rtc.media).toEqual([]); expect(bayo.rtc.media).toEqual([]);
  });

  test('if the caller cannot open its microphone after the callee accepted, the callee is released at once', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    amara.rtc.deny = true;
    await ringing();
    await bayo.calls.accept();
    await until(() => amara.calls.state.status === 'ended', 'caller gives up');
    // Without telling the callee, Bayo would sit in "connecting" with the mic open for 45 s.
    await until(() => bayo.calls.state.status === 'ended', 'callee released', 3_000);
    expect(bayo.rtc.peers[0]!.closed).toBe(true);
  });

  test('the radio dropping mid-call ends the call on both phones and closes media', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    await ringing(); await bayo.calls.accept();
    await until(() => amara.calls.state.status === 'active' && bayo.calls.state.status === 'active', 'both active');
    await air.cut();
    await until(() => amara.calls.state.status === 'ended' && bayo.calls.state.status === 'ended', 'both ended');
    expect(amara.rtc.peers[0]!.closed && bayo.rtc.peers[0]!.closed).toBe(true);
  });

  test('a call action routes to the nearby phone over Wi-Fi, never to Bluetooth, and still opens no media until accepted', async () => {
    await pairPhones(amara, bayo);
    const api = { startPeopleCall: jest.fn() };
    const action = { type: 'people.call.start', route: 'auto', conversation_id: 'c1', media: 'audio', participant_ids: ['bayo'] };
    const deps = { api: api as never, nearby: { calls: amara.calls, service: amara.service } };
    await connect(amara, bayo, 'ble');
    await expect(executeCallClientAction({ ...action, route: 'nearby' }, deps)).rejects.toThrow('Bluetooth cannot carry');
    await connect(amara, bayo, 'wifi');
    await expect(executeCallClientAction(action, deps)).resolves.toEqual({ route: 'nearby', call: null });
    await until(() => bayo.calls.state.status === 'ringing', 'Bayo rings');
    expect(api.startPeopleCall).not.toHaveBeenCalled();
    expect(amara.rtc.media).toEqual([]); expect(bayo.rtc.media).toEqual([]);
  });
});

describe('syncing nearby history to the server', () => {
  const reconciler = (user: string) => ({ reconcile: (delivery: unknown) => server.request<never>(user, '/v1/people/nearby/reconcile', { method: 'POST', body: delivery }) });
  test('both phones upload; the server checks sender signature + recipient receipt and keeps one copy of each message', async () => {
    await pairPhones(amara, bayo); await connect(amara, bayo);
    const m1 = await amara.service.send(bayo.device, 'text', { text: 'Offline hello' }); await pause(5);
    const m2 = await bayo.service.send(amara.device, 'text', { text: 'Offline reply' });
    const notes = await amara.service.send(bayo.device, 'bundle', { bundle: { kind: 'notes', title: 'Lesson', payload: { text: 'x' } } });
    await until(async () => (await Promise.all([delivered(amara, m1), delivered(bayo, m2), delivered(amara, notes)])).every(Boolean), 'delivered');
    await air.walkAway('bayo');
    const unsent = await amara.service.send(bayo.device, 'text', { text: 'Never reached Bayo' });

    server.offline = true;
    await expect(amara.service.synchronize(reconciler('amara'))).rejects.toThrow('Network');
    server.offline = false;
    await amara.service.synchronize(reconciler('amara'));
    await bayo.service.synchronize(reconciler('bayo'));

    expect(server.rooms.get('direct-amara-bayo')!.map((m) => [m.id, m.user_id, m.text])).toEqual([[m1, 'amara', 'Offline hello'], [m2, 'bayo', 'Offline reply']]);
    expect(server.imports.has(notes)).toBe(true); // Bayo's received classroom copy
    expect(server.imports.has(unsent)).toBe(false); // no receipt = not proven delivered = not uploaded
    expect((await amara.store.pending()).map((row) => row.id)).toEqual([unsent]);
    expect(await bayo.store.pending()).toEqual([]);
    const requests = server.log.length;
    await amara.service.synchronize(reconciler('amara')); await bayo.service.synchronize(reconciler('bayo'));
    expect(server.log.length).toBe(requests);

    // A journal row whose recipient receipt was forged is refused by the server and stays unsynced.
    const forged = amara.service.crypto.create(bayo.identity, 'text', { text: 'I never got a receipt' });
    await amara.store.put({ ...forged, receipt: amara.service.crypto.receipt(forged) }, bayo.device, true);
    await expect(amara.service.synchronize(reconciler('amara'))).rejects.toThrow('403');
    expect((await amara.store.get(JSON.parse(forged.body).id))!.synced).toBe(false);
  });
});
