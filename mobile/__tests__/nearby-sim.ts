/* Two-phone simulator: the REAL nearby code runs on each simulated phone; only the radio (Wi-Fi/Bluetooth),
   phone storage, WebRTC media and the STEER server are replaced by in-memory fakes. */
import { createHash, randomBytes } from 'node:crypto';
import nacl from 'tweetnacl';
import { b64, bytes, enrollment, MAX_FRAME, newIdentity, NearbyCrypto, pairingCode, RECEIPT_PREFIX, unbase, verifyCertificate,
  type Authority, type Certificate, type Content, type Delivery, type PrivateIdentity } from '../src/nearby/crypto';
import { frame, FrameReader } from '../src/nearby/framing';
import { BLE_LIMIT } from '../src/nearby/ble';
import type { Medium, NearbyLink, NearbyPeer, NearbyTransport } from '../src/nearby/transport';
import type { ShareFiles } from '../src/nearby/share-files';
import type { ShareManifest } from '../src/nearby/shares';
import { NearbyCalls, type Candidate, type Description, type LocalRtcPeer, type RtcFactory } from '../src/nearby/calls';
import { NearbyService } from '../src/nearby/service';
import { NearbyStore } from '../src/nearby/store';
import { NodeSqlite } from './helpers';

export const random = (size: number) => new Uint8Array(randomBytes(size));
export const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

export async function until(predicate: () => boolean | Promise<boolean>, what = 'condition', ms = 20_000): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await predicate()) return; await new Promise<void>((resolve) => setTimeout(resolve, 3)); }
  throw new Error(`Simulated phones never reached: ${what}`);
}
export const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** Let in-flight radio traffic settle (used to prove that something did NOT happen). */
export async function settle(rounds = 40): Promise<void> { for (let i = 0; i < rounds; i++) await tick(); }

// ---------------------------------------------------------------- radio
export interface Packet { from: string; to: string; medium: Medium; data: Uint8Array }
let seed = 7;
const nextSize = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return 1 + (seed % 1460); };

class SimLink implements NearbyLink {
  other!: SimLink;
  isClosed = false;
  private listeners = new Set<(data: Uint8Array) => void>();
  private closing = new Set<() => void>();
  private queue = Promise.resolve();
  private reader: FrameReader;
  constructor(readonly id: string, readonly medium: Medium, private air: Air, readonly owner: SimTransport) {
    this.reader = new FrameReader((data) => { for (const listener of [...this.listeners]) listener(data); }, this.limit);
  }
  private get limit() { return this.medium === 'ble' ? BLE_LIMIT : MAX_FRAME; }
  async send(data: Uint8Array): Promise<void> {
    if (this.isClosed) throw new Error('Link closed');
    if (this.air.isAway(this.owner.label) || this.air.isAway(this.other.owner.label)) { await this.close(); throw new Error('Peer out of range'); }
    frame(data, this.limit); // same size refusal as the real transports
    const packet: Packet = { from: this.owner.label, to: this.other.owner.label, medium: this.medium, data: data.slice() };
    this.air.sniffed.push(packet);
    if (this.air.drop(packet)) return; // lost in the air
    const encoded = frame(this.air.tamper(packet) ?? packet.data, this.limit);
    const target = this.other;
    // Stream bytes in order, split like TCP segments (Wi-Fi) or 20-byte GATT writes (BLE).
    target.queue = target.queue.then(async () => {
      await tick();
      for (let offset = 0; offset < encoded.length && !target.isClosed;) {
        const size = this.medium === 'ble' ? 20 : nextSize();
        try { target.reader.push(encoded.subarray(offset, offset + size)); } catch { await target.close(); return; }
        offset += size;
      }
    });
  }
  receive(listener: (data: Uint8Array) => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  closed(listener: () => void) { this.closing.add(listener); return () => { this.closing.delete(listener); }; }
  async close(): Promise<void> {
    if (this.isClosed) return;
    for (const end of [this, this.other]) end.isClosed = true;
    this.air.links.delete(this); this.air.links.delete(this.other);
    for (const end of [this, this.other]) { for (const listener of [...end.closing]) listener(); end.closing.clear(); end.listeners.clear(); }
  }
}

export class SimTransport implements NearbyTransport {
  listener?: (peer: NearbyPeer) => void;
  incoming?: (link: NearbyLink) => void;
  closedCount = 0;
  constructor(private air: Air, readonly medium: Medium, readonly label: string, readonly name: string,
    readonly deviceId: string | undefined, readonly host: string) {}
  get peer(): NearbyPeer {
    return this.medium === 'wifi'
      ? { id: `${this.name}._steer-nearby._tcp.local.`, medium: 'wifi', name: this.name, host: this.host, port: 41_000, beacon: this.deviceId, device: this.deviceId }
      : { id: `ble:${this.label}`, medium: 'ble', name: this.name };
  }
  async discover(listener: (peer: NearbyPeer) => void, incoming: (link: NearbyLink) => void): Promise<void> {
    if (this.air.radioOff.has(`${this.label}:${this.medium}`)) throw new Error(`${this.medium} is off`);
    this.listener = listener; this.incoming = incoming; this.air.join(this);
  }
  connect(peer: NearbyPeer): Promise<NearbyLink> { return this.air.connect(this, peer); }
  async close(): Promise<void> { this.closedCount += 1; this.air.leave(this); }
}

/** The shared air between simulated phones: discovery, links, packet loss, tampering, range. */
export class Air {
  readonly sniffed: Packet[] = [];
  readonly links = new Set<SimLink>();
  readonly radioOff = new Set<string>();
  drop: (packet: Packet) => boolean = () => false;
  tamper: (packet: Packet) => Uint8Array | null = () => null;
  private stations = new Set<SimTransport>();
  private away = new Set<string>();
  private hosts = 10;
  transport(medium: Medium, label: string, name: string, deviceId?: string): SimTransport {
    return new SimTransport(this, medium, label, name, deviceId, `192.168.49.${this.hosts++}`);
  }
  isAway(label: string) { return this.away.has(label); }
  join(station: SimTransport) { this.stations.add(station); this.scan(); }
  leave(station: SimTransport) {
    this.stations.delete(station);
    for (const link of [...this.links]) if (link.owner === station || link.other.owner === station) void link.close();
  }
  /** One discovery round: every listening phone hears every other phone in range (BLE rescans repeat this). */
  scan() {
    for (const a of this.stations) for (const b of this.stations) {
      if (a !== b && a.medium === b.medium && a.label !== b.label && !this.away.has(a.label) && !this.away.has(b.label)) a.listener?.(b.peer);
    }
  }
  async connect(from: SimTransport, peer: NearbyPeer): Promise<NearbyLink> {
    await tick();
    const target = [...this.stations].find((station) => station.medium === peer.medium && station.peer.id === peer.id);
    if (!target || !this.stations.has(from) || this.away.has(target.label) || this.away.has(from.label)) throw new Error('Nearby connection timed out');
    const near = new SimLink(`${from.label}->${target.label}`, peer.medium, this, from);
    const far = new SimLink(`${target.label}<-${from.label}`, peer.medium, this, target);
    near.other = far; far.other = near; this.links.add(near);
    target.incoming?.(far);
    return near;
  }
  /** Drop every live link (phones briefly lose the radio) without hiding them from discovery. */
  async cut() { await Promise.all([...this.links].map((link) => link.close())); }
  /** A phone walks out of range: its links drop and nobody can discover or reach it. */
  async walkAway(label: string) {
    this.away.add(label);
    await Promise.all([...this.links].filter((link) => link.owner.label === label || link.other.owner.label === label).map((link) => link.close()));
  }
  comeBack(label: string) { this.away.delete(label); this.scan(); }
  live(a: string, b: string, medium?: Medium) {
    return [...this.links].filter((link) => !link.isClosed && (!medium || link.medium === medium)
      && ((link.owner.label === a && link.other.owner.label === b) || (link.owner.label === b && link.other.owner.label === a))).length;
  }
}

// ---------------------------------------------------------------- phone storage for shares
export class MemoryFiles implements ShareFiles {
  readonly disk = new Map<string, Buffer>();
  readonly reads: { uri: string; offset: number; length: number }[] = [];
  readonly writes: { uri: string; offset: number; length: number }[] = [];
  constructor(private phone: string) {}
  pick(name: string, data: Uint8Array) { const uri = `file:///picked/${this.phone}/${name}`; this.disk.set(uri, Buffer.from(data)); return uri; }
  private get(uri: string) { const value = this.disk.get(uri); if (!value) throw new Error(`No file ${uri}`); return value; }
  async size(uri: string) { return this.get(uri).length; }
  async stage(uri: string, id: string) {
    const target = `mem://${this.phone}/outbox/${id}`; this.disk.set(target, Buffer.from(this.get(uri)));
    return { uri: target, size: this.get(target).length, sha256: sha256(this.get(target)) };
  }
  async allocate(transfer: string, file: string) {
    const target = `mem://${this.phone}/inbox/${transfer}/${file}`; if (!this.disk.has(target)) this.disk.set(target, Buffer.alloc(0)); return target;
  }
  async read(uri: string, offset: number, length: number) {
    this.reads.push({ uri, offset, length }); return new Uint8Array(this.get(uri).subarray(offset, offset + length));
  }
  async write(uri: string, offset: number, data: Uint8Array) {
    this.writes.push({ uri, offset, length: data.length });
    let value = this.get(uri);
    if (value.length < offset + data.length) value = Buffer.concat([value, Buffer.alloc(offset + data.length - value.length)]);
    value.set(data, offset); this.disk.set(uri, value);
  }
  async digest(uri: string) { return sha256(this.get(uri)); }
  async remove(uri: string) { this.disk.delete(uri); }
}

// ---------------------------------------------------------------- WebRTC stand-in
export class FakePeer implements LocalRtcPeer {
  local?: Description; remote?: Description; received: Candidate[] = []; closed = false; connected = false;
  constructor(private host: string, private ice: (candidate: Candidate) => void, private stream: (value: unknown) => void, readonly ended: () => void) {}
  private gather() {
    // Real WebRTC emits candidates right after setLocalDescription, often before the SDP is signalled.
    queueMicrotask(() => {
      this.ice({ candidate: `candidate:1 1 udp 2122260223 ${this.host} 50000 typ host`, sdpMid: '0', sdpMLineIndex: 0 });
      this.ice({ candidate: 'candidate:2 1 udp 1686052607 203.0.113.9 50001 typ srflx raddr 0.0.0.0 rport 0', sdpMid: '0', sdpMLineIndex: 0 });
    });
  }
  private sdp(type: string) { return `v=0\r\no=- 1 1 IN IP4 ${this.host}\r\ns=${type}\r\nc=IN IP4 0.0.0.0\r\n`; }
  private maybeConnect() {
    if (!this.connected && !this.closed && this.local && this.remote && this.received.length) { this.connected = true; this.stream({ id: `stream-to-${this.host}` }); }
  }
  async offer() { this.local = { type: 'offer', sdp: this.sdp('offer') }; this.gather(); return this.local; }
  async answer(offer: Description) { this.remote = offer; this.local = { type: 'answer', sdp: this.sdp('answer') }; this.gather(); this.maybeConnect(); return this.local; }
  async accept(answer: Description) { this.remote = answer; this.maybeConnect(); }
  async candidate(candidate: Candidate) { this.received.push(candidate); this.maybeConnect(); }
  close() { this.closed = true; }
}
export class FakeRtc implements RtcFactory {
  /** Each entry = the microphone (and camera if video) was opened. */
  readonly media: { video: boolean }[] = [];
  readonly peers: FakePeer[] = [];
  deny = false;
  constructor(private host: string) {}
  async create(video: boolean, ice: (candidate: Candidate) => void, remote: (stream: unknown) => void, ended: () => void): Promise<LocalRtcPeer> {
    if (this.deny) throw new Error('Call microphone/camera permission was denied');
    this.media.push({ video });
    const peer = new FakePeer(this.host, ice, remote, ended); this.peers.push(peer); return peer;
  }
}

// ---------------------------------------------------------------- STEER server + signing authority
interface Device { user: string; sign_key: string; box_key: string; revoked: boolean }
export class FakeServer {
  readonly key = nacl.sign.keyPair.fromSeed(random(32));
  readonly authority: Authority = { realm: sha256(this.key.publicKey), public_key: b64(this.key.publicKey) };
  readonly devices = new Map<string, Device>();
  readonly blocks = new Map<string, Set<string>>();
  readonly imports = new Map<string, { hash: string; conversation_id: string | null }>();
  readonly rooms = new Map<string, { id: string; conversation_id: string; user_id: string; text: unknown; created_at: string }[]>();
  readonly shares = new Map<string, { owner: string; manifest: ShareManifest; chunks: Map<string, Map<number, Buffer>>; status: string }>();
  readonly log: { user: string; method: string; path: string }[] = [];
  offline = false;

  /** The test signing authority. Lets tests mint expired/future/foreign certificates too. */
  issue(user: string, keys: PrivateIdentity, times: { issued_at?: number; expires_at?: number } = {}, signer = this.key): Certificate {
    const pub = enrollment(keys); const now = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({ v: 1, realm: this.authority.realm, user_id: user, handle: user, device_id: pub.device_id,
      sign_key: pub.sign_key, box_key: pub.box_key, issued_at: times.issued_at ?? now, expires_at: times.expires_at ?? now + 90 * 86400 });
    return { body, signature: b64(nacl.sign.detached(bytes(body), signer.secretKey)) };
  }
  enroll(user: string, body: { device_id: string; sign_key: string; box_key: string; proof: string }) {
    const signed = bytes(`steer-nearby-enroll-v1\n${body.device_id}\n${body.sign_key}\n${body.box_key}`);
    if (!nacl.sign.detached.verify(signed, unbase(body.proof, 64), unbase(body.sign_key, 32))) throw new Error('403 enrollment proof failed');
    const prior = this.devices.get(body.device_id);
    if (prior && (prior.user !== user || prior.sign_key !== body.sign_key || prior.revoked)) throw new Error('409 identity cannot be reassigned');
    this.devices.set(body.device_id, { user, sign_key: body.sign_key, box_key: body.box_key, revoked: false });
    const now = Math.floor(Date.now() / 1000);
    const cert = JSON.stringify({ v: 1, realm: this.authority.realm, user_id: user, handle: user, device_id: body.device_id,
      sign_key: body.sign_key, box_key: body.box_key, issued_at: now, expires_at: now + 90 * 86400 });
    return { authority: this.authority, certificate: { body: cert, signature: b64(nacl.sign.detached(bytes(cert), this.key.secretKey)) } };
  }
  private proof(actor: string, delivery: Required<Delivery>): Content {
    const content = JSON.parse(delivery.body) as Content;
    if (![content.from_user, content.to_user].includes(actor) || content.from_user === content.to_user) throw new Error('403 other accounts');
    if (content.realm !== this.authority.realm) throw new Error('422 realm');
    if (this.blocks.get(content.from_user)?.has(content.to_user) || this.blocks.get(content.to_user)?.has(content.from_user)) throw new Error('403 blocked');
    for (const [device, owner, signature, prefix] of [[content.from_device, content.from_user, delivery.signature, ''],
      [content.to_device, content.to_user, delivery.receipt, RECEIPT_PREFIX]] as const) {
      const known = this.devices.get(device);
      if (!known || known.user !== owner || known.revoked) throw new Error('403 device missing or revoked');
      if (!nacl.sign.detached.verify(bytes(prefix + delivery.body), unbase(signature, 64), unbase(known.sign_key, 32))) throw new Error('403 signature');
    }
    return content;
  }
  reconcile(actor: string, delivery: Required<Delivery>) {
    const content = this.proof(actor, delivery);
    if (content.kind === 'share') throw new Error('422 use share import');
    const digest = sha256(bytes(delivery.body)); const prior = this.imports.get(content.id);
    if (prior) { if (prior.hash !== digest) throw new Error('409 conflicting id'); return { id: content.id, conversation_id: prior.conversation_id, share_id: null, duplicate: true }; }
    let conversation: string | null = null;
    if (content.kind === 'text') {
      conversation = `direct-${[content.from_user, content.to_user].sort().join('-')}`;
      const room = this.rooms.get(conversation) ?? []; this.rooms.set(conversation, room);
      room.push({ id: content.id, conversation_id: conversation, user_id: content.from_user, text: content.payload.text, created_at: content.created_at });
    }
    this.imports.set(content.id, { hash: digest, conversation_id: conversation });
    return { id: content.id, conversation_id: conversation, share_id: content.kind === 'bundle' ? `bundle-${content.id}` : null, duplicate: false };
  }
  private state(id: string) {
    const share = this.shares.get(id)!;
    const missing: Record<string, number[]> = {};
    for (const file of share.manifest.files) {
      const have = share.chunks.get(file.id)!;
      missing[file.id] = Array.from({ length: Math.ceil(file.size / file.chunk_size) }, (_, i) => i).filter((i) => !have.has(i));
    }
    return { id, status: share.status, missing, documents: {} };
  }
  shareBegin(actor: string, delivery: Required<Delivery>) {
    const content = this.proof(actor, delivery);
    if (content.kind !== 'share') throw new Error('422 not a share');
    if (!this.shares.has(content.id)) {
      const manifest = content.payload.manifest as ShareManifest;
      this.shares.set(content.id, { owner: actor, manifest, status: 'pending', chunks: new Map(manifest.files.map((file) => [file.id, new Map()])) });
    }
    return this.state(content.id);
  }
  shareChunk(transfer: string, file: string, index: number, data: string) {
    this.shares.get(transfer)!.chunks.get(file)!.set(index, Buffer.from(data, 'base64')); return {};
  }
  shareFinish(transfer: string) {
    const share = this.shares.get(transfer)!;
    for (const file of share.manifest.files) {
      const chunks = share.chunks.get(file.id)!;
      const whole = Buffer.concat([...chunks.keys()].sort((a, b) => a - b).map((i) => chunks.get(i)!));
      if (sha256(whole) !== file.sha256) throw new Error('409 file hash mismatch');
    }
    share.status = 'ready'; return this.state(transfer);
  }
  file(transfer: string, file: string): Buffer {
    const chunks = this.shares.get(transfer)!.chunks.get(file)!;
    return Buffer.concat([...chunks.keys()].sort((a, b) => a - b).map((i) => chunks.get(i)!));
  }
  /** The REST surface prepareNearby() talks to, for one signed-in user. */
  async request<T>(user: string, path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
    const method = options.method ?? 'GET'; const body = options.body as Record<string, unknown>;
    this.log.push({ user, method, path });
    if (this.offline) throw new Error('Network request failed');
    let match: RegExpMatchArray | null;
    const out = (() => {
      if (path === '/v1/people/me') return { id: user, handle: user };
      if (path === '/v1/people/nearby/devices' && method === 'POST') return this.enroll(user, body as never);
      if (path === '/v1/people/nearby/devices/check') {
        const certs = (body.certificates as Certificate[] | undefined) ?? [];
        const certified = new Set<string>();
        for (const cert of certs) {
          try { certified.add(verifyCertificate(cert, this.authority).device_id); } catch { /* ignore */ }
        }
        return Object.fromEntries((body.devices as string[]).map((device) => {
          const row = this.devices.get(device);
          return [device, Boolean(row && !row.revoked && (row.user === user || certified.has(device)))];
        }));
      }
      if (path === '/v1/people/blocks' && method === 'GET') return [...(this.blocks.get(user) ?? [])].map((user_id) => ({ user_id }));
      if (path === '/v1/people/blocks' && method === 'POST') { const set = this.blocks.get(user) ?? new Set(); set.add(body.user_id as string); this.blocks.set(user, set); return {}; }
      if (path === '/v1/people/nearby/reconcile') return this.reconcile(user, body as never);
      if (path === '/v1/share/import') return this.shareBegin(user, body as never);
      if ((match = path.match(/^\/v1\/share\/import\/([a-f0-9]{32})\/files\/([a-f0-9]{32})\/chunks\/(\d+)$/))) return this.shareChunk(match[1]!, match[2]!, Number(match[3]), body.data as string);
      if ((match = path.match(/^\/v1\/share\/import\/([a-f0-9]{32})\/finish$/))) return this.shareFinish(match[1]!);
      if ((match = path.match(/^\/v1\/people\/conversations\/([^/?]+)\/messages/))) return { messages: this.rooms.get(decodeURIComponent(match[1]!)) ?? [], has_more: false, next_before: 0 };
      throw new Error(`404 ${method} ${path}`);
    })();
    return JSON.parse(JSON.stringify(out)) as T;
  }
  /** A stand-in for ApiClient as prepareNearby() uses it (signed in + activated). */
  api(user: string) {
    const server = this;
    return { scope: `steer.example:${user}`, featuresActive: true, currentSession: { user: { id: user } },
      restore: async () => {}, requireActivated: async () => {},
      subscribe: () => () => {}, subscribeFeatureAccess: () => () => {},
      request: <T>(path: string, options?: { method?: string; body?: unknown }) => server.request<T>(user, path, options) };
  }
}

// ---------------------------------------------------------------- a whole simulated phone (service level)
export type Phone = Awaited<ReturnType<typeof phone>>;
export async function phone(server: FakeServer, air: Air, user: string, options: { certificate?: (keys: PrivateIdentity) => Certificate } = {}) {
  const keys = newIdentity(random);
  const certificate = options.certificate?.(keys) ?? server.enroll(user, enrollment(keys)).certificate;
  const identity = verifyCertificate(certificate, server.authority);
  const db = new NodeSqlite();
  const store = new NearbyStore(db, `steer.example:${user}`); await store.initialize();
  const service = new NearbyService(new NearbyCrypto(identity, keys, random), server.authority, store);
  const files = new MemoryFiles(user);
  const newId = () => randomBytes(16).toString('hex');
  const shares = store.shares(service, files, newId); await shares.initialize();
  const wifi = air.transport('wifi', user, `steer-${user}`, identity.device_id);
  const ble = air.transport('ble', user, `STEER-${identity.device_id.slice(0, 12)}`);
  const rtc = new FakeRtc(wifi.host);
  const calls = new NearbyCalls(service, rtc, newId);
  const received: Content[] = [];
  service.onContent((event) => received.push(event.content));
  return { user, keys, certificate, identity, device: identity.device_id, authority: server.authority, qr: JSON.stringify({ v: 1, certificate }),
    db, store, service, files, shares, rtc, calls, wifi, ble, received,
    async close() { shares.dispose(); await calls.dispose(); await service.close(); await db.closeAsync(); } };
}

/** Pair two phones the way people do: scan the other QR, compare the code on both screens, confirm. */
export async function pairPhones(a: Phone, b: Phone): Promise<string> {
  const seenByA = verifyCertificate((JSON.parse(b.qr) as { certificate: Certificate }).certificate, a.authority);
  const seenByB = verifyCertificate((JSON.parse(a.qr) as { certificate: Certificate }).certificate, b.authority);
  const codeA = pairingCode(a.identity, seenByA), codeB = pairingCode(b.identity, seenByB);
  if (codeA !== codeB) throw new Error('codes differ');
  await a.service.pair(b.certificate, codeA); await b.service.pair(a.certificate, codeB);
  return codeA;
}

/** Bring both radios up and let `a` dial `b` (the native wiring does the same after discovery). */
export async function connect(a: Phone, b: Phone, medium: Medium = 'wifi'): Promise<void> {
  const ta = a[medium], tb = b[medium];
  const found: NearbyPeer[] = [];
  if (!ta.listener) await ta.discover((peer) => found.push(peer), (link) => a.service.attachIncoming(link));
  if (!tb.listener) await tb.discover(() => {}, (link) => b.service.attachIncoming(link));
  const link = await ta.connect(tb.peer);
  await a.service.attachPeer(b.device, link);
  await until(() => [medium, 'wifi'].includes(b.service.medium(a.device) ?? ''), `${b.user} sees ${a.user} over ${medium}`);
}

/** Hook for prepareNearby(): the mocked WifiTransport/BleTransport constructors build simulated radios here. */
export const ether = {
  air: new Air(),
  labels: new Map<string, string>(), // device id -> person, for readable packet logs
  label(device?: string, name?: string) {
    for (const [id, user] of this.labels) if (id === device || name === `STEER-${id.slice(0, 12)}`) return user;
    return device ?? name ?? 'unknown';
  },
  wifi(name: string, device: string) { return this.air.transport('wifi', this.label(device), name, device); },
  ble(name: string) { return this.air.transport('ble', this.label(undefined, name), name); },
};
