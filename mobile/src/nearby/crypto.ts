import nacl from 'tweetnacl';
import { Buffer } from 'buffer';

export const bytes = (value: string) => new Uint8Array(Buffer.from(value, 'utf8'));
export const text = (value: Uint8Array) => Buffer.from(value).toString('utf8');
export const b64 = (value: Uint8Array) => Buffer.from(value).toString('base64');
export const hash = (value: string) => Buffer.from(nacl.hash(bytes(value))).toString('hex');
export function unbase(value: string, size?: number): Uint8Array {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('Invalid key encoding');
  const data = new Uint8Array(Buffer.from(value, 'base64'));
  if (b64(data) !== value || (size !== undefined && data.length !== size)) throw new Error('Invalid key length');
  return data;
}
export type RandomBytes = (size: number) => Uint8Array;
export interface PrivateIdentity { device_id: string; sign_secret: string; box_secret: string }
export interface Authority { realm: string; public_key: string }
export interface Certificate { body: string; signature: string }
export interface Identity {
  v: 1; realm: string; user_id: string; handle: string; device_id: string;
  sign_key: string; box_key: string; issued_at: number; expires_at: number;
}
export interface Content {
  v: 1; realm: string; id: string; from_user: string; to_user: string; from_device: string; to_device: string;
  created_at: string; kind: 'text' | 'bundle' | 'signal' | 'live' | 'hello' | 'share' | 'share_chunk' | 'share_need' | 'share_done'; payload: Record<string, unknown>;
}
export interface Delivery { body: string; signature: string; receipt?: string }
type Packet = { kind: 'content'; delivery: Delivery } | { kind: 'receipt'; id: string; signature: string };
export const RECEIPT_PREFIX = 'steer-nearby-receipt-v1\n';
export const MAX_FRAME = 256_000;

export function newIdentity(random: RandomBytes): PrivateIdentity {
  return { device_id: Buffer.from(random(16)).toString('hex'),
    sign_secret: b64(nacl.sign.keyPair.fromSeed(random(32)).secretKey), box_secret: b64(random(32)) };
}
export function enrollment(keys: PrivateIdentity) {
  const sign_key = b64(nacl.sign.keyPair.fromSecretKey(unbase(keys.sign_secret, 64)).publicKey);
  const box_key = b64(nacl.box.keyPair.fromSecretKey(unbase(keys.box_secret, 32)).publicKey);
  const proof = b64(nacl.sign.detached(bytes(`steer-nearby-enroll-v1\n${keys.device_id}\n${sign_key}\n${box_key}`), unbase(keys.sign_secret, 64)));
  return { device_id: keys.device_id, sign_key, box_key, proof };
}

export function verifyCertificate(certificate: Certificate, authority: Authority, now = Date.now()): Identity {
  if (certificate.body.length > 2000 || !nacl.sign.detached.verify(bytes(certificate.body), unbase(certificate.signature, 64), unbase(authority.public_key, 32))) {
    throw new Error('Untrusted nearby identity');
  }
  const value = JSON.parse(certificate.body) as Identity;
  if (value.v !== 1 || value.realm !== authority.realm || !/^[0-9a-f]{32}$/.test(value.device_id)
    || !value.user_id || !/^[a-z0-9_.]{3,30}$/.test(value.handle)
    || !Number.isFinite(value.expires_at) || !Number.isFinite(value.issued_at)
    || value.expires_at * 1000 <= now || value.issued_at * 1000 > now + 300_000) throw new Error('Invalid or expired nearby identity');
  unbase(value.sign_key, 32); unbase(value.box_key, 32);
  return value;
}
export function pairingCode(left: Identity, right: Identity): string {
  return hash([`${left.realm}:${left.device_id}:${left.sign_key}:${left.box_key}`,
    `${right.realm}:${right.device_id}:${right.sign_key}:${right.box_key}`].sort().join('\n')).slice(0, 12).toUpperCase();
}
export const BEACON_WINDOW_MS = 15 * 60 * 1000;
/** Rotating 15-minute discovery pseudonym derived from the device's certificate; never broadcasts permanent device_id. */
export function discoveryBeacon(identity: Pick<Identity, 'realm' | 'device_id' | 'sign_key'>, now = Date.now(), slotOffset = 0): string {
  const slot = Math.floor(now / BEACON_WINDOW_MS) + slotOffset;
  return hash(`steer-nearby-beacon-v1:${identity.realm}:${identity.device_id}:${identity.sign_key}:${slot}`).slice(0, 32);
}
export function matchesDiscoveryBeacon(identity: Pick<Identity, 'realm' | 'device_id' | 'sign_key'>, candidate: string, now = Date.now()): boolean {
  for (const offset of [-1, 0, 1]) {
    const expected = discoveryBeacon(identity, now, offset);
    if (candidate === expected || candidate === `STEER-${expected.slice(0, 12)}`) return true;
  }
  return false;
}

/** Audited primitives: Ed25519 signatures; X25519/XSalsa20-Poly1305 authenticated boxes. */
export class NearbyCrypto {
  constructor(readonly identity: Identity, private keys: PrivateIdentity, private random: RandomBytes) {
    const info = enrollment(keys);
    if (identity.device_id !== info.device_id || identity.sign_key !== info.sign_key || identity.box_key !== info.box_key) throw new Error('Nearby private keys do not match identity');
  }
  create(peer: Identity, kind: Content['kind'], payload: Content['payload'], id?: string): Delivery {
    if (id !== undefined && !/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid nearby message ID');
    const content: Content = { v: 1, realm: this.identity.realm, id: id ?? Buffer.from(this.random(16)).toString('hex'),
      from_user: this.identity.user_id, to_user: peer.user_id, from_device: this.identity.device_id, to_device: peer.device_id,
      created_at: new Date().toISOString(), kind, payload };
    const body = JSON.stringify(content);
    if (bytes(body).length > 100_000) throw new Error('Nearby content is too large');
    return { body, signature: b64(nacl.sign.detached(bytes(body), unbase(this.keys.sign_secret, 64))) };
  }
  receipt(delivery: Delivery): string {
    return b64(nacl.sign.detached(bytes(RECEIPT_PREFIX + delivery.body), unbase(this.keys.sign_secret, 64)));
  }
  verifyReceipt(delivery: Delivery, signature: string, peer: Identity): boolean {
    return nacl.sign.detached.verify(bytes(RECEIPT_PREFIX + delivery.body), unbase(signature, 64), unbase(peer.sign_key, 32));
  }
  seal(peer: Identity, packet: Packet): Uint8Array {
    const nonce = this.random(nacl.box.nonceLength);
    const ciphertext = nacl.box(bytes(JSON.stringify(packet)), nonce, unbase(peer.box_key, 32), unbase(this.keys.box_secret, 32));
    const wire = bytes(JSON.stringify({ v: 1, from: this.identity.device_id, to: peer.device_id, nonce: b64(nonce), box: b64(ciphertext) }));
    if (wire.length > MAX_FRAME) throw new Error('Nearby frame is too large');
    return wire;
  }
  open(peer: Identity, wire: Uint8Array): Packet {
    if (wire.length > MAX_FRAME) throw new Error('Nearby frame is too large');
    const envelope = JSON.parse(text(wire)) as { v: number; from: string; to: string; nonce: string; box: string };
    if (envelope.v !== 1 || envelope.from !== peer.device_id || envelope.to !== this.identity.device_id) throw new Error('Unexpected nearby device');
    const plaintext = nacl.box.open(unbase(envelope.box), unbase(envelope.nonce, 24), unbase(peer.box_key, 32), unbase(this.keys.box_secret, 32));
    if (!plaintext) throw new Error('Nearby decryption failed');
    const packet = JSON.parse(text(plaintext)) as Packet;
    if (packet.kind === 'receipt') {
      if (!/^[0-9a-f]{32}$/.test(packet.id)) throw new Error('Invalid receipt');
      unbase(packet.signature, 64);
      return packet;
    }
    if (packet.kind !== 'content' || typeof packet.delivery?.body !== 'string' || bytes(packet.delivery.body).length > 100_000) throw new Error('Invalid nearby packet');
    const delivery = packet.delivery;
    if (!nacl.sign.detached.verify(bytes(delivery.body), unbase(delivery.signature, 64), unbase(peer.sign_key, 32))) throw new Error('Nearby signature failed');
    const value = JSON.parse(delivery.body) as Content;
    if (value.v !== 1 || value.realm !== this.identity.realm || !/^[0-9a-f]{32}$/.test(value.id)
      || value.from_device !== peer.device_id || value.to_device !== this.identity.device_id
      || value.from_user !== peer.user_id || value.to_user !== this.identity.user_id
      || !['text', 'bundle', 'signal', 'live', 'hello', 'share', 'share_chunk', 'share_need', 'share_done'].includes(value.kind) || !value.payload || Array.isArray(value.payload)
      || typeof value.payload !== 'object' || !Number.isFinite(Date.parse(value.created_at))
      || Date.parse(value.created_at) > Date.now() + 300_000) throw new Error('Invalid nearby content');
    return packet;
  }
}
